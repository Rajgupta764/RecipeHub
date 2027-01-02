import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import type { AiService } from '@nestjs/ai';
import type { RecipeSummary } from '../recipes/recipes.service.js';
import type { SearchService } from '../search/search.service.js';
import type { MatchResult } from '../search/match.js';
import { KitchenAssistantService, type AssistResponse } from './kitchen-assistant.service.js';

function makeSummary(
  id: string,
  overrides: Partial<RecipeSummary> = {},
): RecipeSummary {
  return {
    id,
    slug: `${id}-slug`,
    title: `Recipe ${id}`,
    description: 'desc',
    coverImageUrl: null,
    prepTimeMin: 10,
    cookTimeMin: 20,
    servings: 2,
    isVeg: true,
    likeCount: 0,
    commentCount: 0,
    ratingAvg: 0,
    ratingCount: 0,
    visibility: 'PUBLIC',
    createdAt: new Date('2026-12-01'),
    author: { id: 'u1', name: 'Chef', username: 'chef', avatarUrl: null },
    category: { name: 'Lunch', slug: 'lunch' },
    cuisine: { name: 'Indian', slug: 'indian' },
    ...overrides,
  };
}

function makeMatch(percent: number, missing: string[] = []): MatchResult {
  return {
    matched: percent > 0 ? 1 : 0,
    total: 1,
    percent,
    missing,
    matchedNames: percent > 0 ? ['potato'] : [],
  };
}

describe('KitchenAssistantService.assist (FEATURES C6)', () => {
  let env: Record<string, string>;
  let config: { get: ReturnType<typeof vi.fn> };
  let search: { rankForAssistant: ReturnType<typeof vi.fn> };
  let ai: { generateObject: ReturnType<typeof vi.fn>; generateText: ReturnType<typeof vi.fn> };
  let service: KitchenAssistantService;

  const parsedPantry = {
    ingredients: [
      { name: 'potato', quantity: 2, unit: null },
      { name: 'onion', quantity: 1, unit: null },
    ],
    maxTimeMin: null,
    veg: null,
    note: 'dinner in a hurry',
  };

  const fast = makeSummary('fast', { prepTimeMin: 5, cookTimeMin: 10, ratingAvg: 4, ratingCount: 5 });
  const slow = makeSummary('slow', { prepTimeMin: 20, cookTimeMin: 40, ratingAvg: 4, ratingCount: 5 });

  beforeEach(() => {
    env = { AI_API_KEY: 'test-key', AI_ENABLED: 'true' };
    config = { get: vi.fn((key: string) => env[key]) };
    search = { rankForAssistant: vi.fn() };
    ai = { generateObject: vi.fn(), generateText: vi.fn() };
    service = new KitchenAssistantService(
      config as unknown as ConfigService,
      search as unknown as SearchService,
      ai as unknown as AiService,
    );
  });

  it('uses the model parse, ranks complete matches by blended score and returns the tip', async () => {
    ai.generateObject.mockResolvedValue({ object: parsedPantry });
    ai.generateText.mockResolvedValue({ text: '  Fast Potato wins — parboil the potatoes first.  ' });
    search.rankForAssistant.mockResolvedValue([
      { recipe: slow, match: makeMatch(100) },
      { recipe: fast, match: makeMatch(100) },
    ]);

    const res = await service.assist({ text: '2 potatoes and 1 onion' });

    expect(res.aiAssisted).toBe(true);
    expect(res.parsed).toEqual(parsedPantry);
    expect(res.matchMode).toBe('complete');
    expect(res.tip).toBe('Fast Potato wins — parboil the potatoes first.');
    expect(search.rankForAssistant).toHaveBeenCalledWith({
      ingredients: ['potato', 'onion'],
      filters: { maxTotalTime: undefined, veg: undefined },
    });
    expect(res.results.map((r) => r.recipe.id)).toEqual(['fast', 'slow']);
    expect(res.results[0].totalTimeMin).toBe(15);
    expect(res.results[0].score).toBeGreaterThan(res.results[1].score);
  });

  it('prefers complete matches and drops closest matches when any complete one exists', async () => {
    search.rankForAssistant.mockResolvedValue([
      { recipe: fast, match: makeMatch(50, ['onion']) },
      { recipe: slow, match: makeMatch(100) },
    ]);

    const res = await service.assist({ text: 'potato' });

    expect(res.matchMode).toBe('complete');
    expect(res.results.map((r) => r.recipe.id)).toEqual(['slow']);
  });

  it('returns closest matches ranked by fewest missing ingredients when none are complete', async () => {
    const close = makeSummary('close', { prepTimeMin: 10, cookTimeMin: 20, ratingAvg: 4, ratingCount: 5 });
    const far = makeSummary('far', { prepTimeMin: 10, cookTimeMin: 20, ratingAvg: 5, ratingCount: 50 });
    search.rankForAssistant.mockResolvedValue([
      { recipe: far, match: makeMatch(50, ['onion', 'tomato']) },
      { recipe: close, match: makeMatch(50, ['onion']) },
    ]);

    const res = await service.assist({ text: 'potato' });

    expect(res.matchMode).toBe('closest');
    expect(res.results.map((r) => r.recipe.id)).toEqual(['close', 'far']);
    expect(res.results[0].match.missing).toEqual(['onion']);
  });

  it('falls back to the deterministic parser when the model call fails', async () => {
    ai.generateObject.mockRejectedValue(new Error('quota exceeded'));
    search.rankForAssistant.mockResolvedValue([{ recipe: fast, match: makeMatch(100) }]);

    const res = await service.assist({ text: '2 potatoes, 1 onion' });

    expect(res.aiAssisted).toBe(false);
    expect(res.parsed).toBeNull();
    expect(res.matchMode).toBe('complete');
    expect(res.tip).toBeUndefined();
    expect(search.rankForAssistant).toHaveBeenCalledWith(
      expect.objectContaining({ ingredients: ['potatoes', 'onion'] }),
    );
    expect(ai.generateText).not.toHaveBeenCalled();
    expect(res.results).toHaveLength(1);
  });

  it('never calls the model when AI is disabled', async () => {
    env.AI_ENABLED = 'false';
    search.rankForAssistant.mockResolvedValue([]);

    const res = await service.assist({ text: 'potato' });

    expect(ai.generateObject).not.toHaveBeenCalled();
    expect(ai.generateText).not.toHaveBeenCalled();
    expect(res.aiAssisted).toBe(false);
    expect(res.matchMode).toBe('complete');
    expect(search.rankForAssistant).toHaveBeenCalledWith(
      expect.objectContaining({ ingredients: ['potato'] }),
    );
  });

  it('never calls the model when no key is configured', async () => {
    env.AI_API_KEY = '';
    search.rankForAssistant.mockResolvedValue([]);

    await service.assist({ text: 'potato' });

    expect(ai.generateObject).not.toHaveBeenCalled();
  });

  it('keeps the results when only the tip call fails', async () => {
    ai.generateObject.mockResolvedValue({ object: parsedPantry });
    ai.generateText.mockRejectedValue(new Error('model exploded'));
    search.rankForAssistant.mockResolvedValue([{ recipe: fast, match: makeMatch(100) }]);

    const res = await service.assist({ text: '2 potatoes and 1 onion' });

    expect(res.aiAssisted).toBe(true);
    expect(res.tip).toBeUndefined();
    expect(res.results).toHaveLength(1);
  });

  it('splits the text itself when the model reports no ingredients', async () => {
    ai.generateObject.mockResolvedValue({
      object: { ingredients: [], maxTimeMin: null, veg: null, note: null },
    });
    search.rankForAssistant.mockResolvedValue([]);

    await service.assist({ text: 'paneer, peas' });

    expect(search.rankForAssistant).toHaveBeenCalledWith(
      expect.objectContaining({ ingredients: ['paneer', 'peas'] }),
    );
  });

  it('passes the parsed time budget and veg flag as filters', async () => {
    ai.generateObject.mockResolvedValue({
      object: {
        ingredients: [{ name: 'potato', quantity: 2, unit: null }],
        maxTimeMin: 30,
        veg: true,
        note: null,
      },
    });
    search.rankForAssistant.mockResolvedValue([]);

    await service.assist({ text: 'something quick and vegetarian' });

    expect(search.rankForAssistant).toHaveBeenCalledWith(
      expect.objectContaining({ filters: { maxTotalTime: 30, veg: true } }),
    );
  });

  it('answers without results when nothing parses to an ingredient', async () => {
    const res = await service.assist({ text: '  ' });

    expect(res).toMatchObject({
      aiAssisted: false,
      parsed: null,
      matchMode: 'complete',
      results: [],
    });
    expect(search.rankForAssistant).not.toHaveBeenCalled();
  });

  it('caches identical requests for 10 minutes', async () => {
    ai.generateObject.mockResolvedValue({ object: parsedPantry });
    search.rankForAssistant.mockResolvedValue([{ recipe: fast, match: makeMatch(100) }]);

    const first: AssistResponse = await service.assist({ text: '2 potatoes' });
    const second: AssistResponse = await service.assist({ text: '  2 POTATOES ' });

    expect(second).toBe(first);
    expect(search.rankForAssistant).toHaveBeenCalledTimes(1);
    expect(ai.generateObject).toHaveBeenCalledTimes(1);
  });

  it('separates requests that differ in filters', async () => {
    ai.generateObject.mockResolvedValue({ object: parsedPantry });
    search.rankForAssistant.mockResolvedValue([]);

    await service.assist({ text: 'potato' });
    await service.assist({ text: 'potato', veg: true });

    expect(search.rankForAssistant).toHaveBeenCalledTimes(2);
  });
});
