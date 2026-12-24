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
  let search: { byIngredients: ReturnType<typeof vi.fn> };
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
    search = { byIngredients: vi.fn() };
    ai = { generateObject: vi.fn(), generateText: vi.fn() };
    service = new KitchenAssistantService(
      config as unknown as ConfigService,
      search as unknown as SearchService,
      ai as unknown as AiService,
    );
  });

  it('uses the model parse, ranks by blended score and returns the tip', async () => {
    ai.generateObject.mockResolvedValue({ object: parsedPantry });
    ai.generateText.mockResolvedValue({ text: '  Fast Potato wins — parboil the potatoes first.  ' });
    search.byIngredients.mockResolvedValue({
      items: [
        { recipe: slow, match: makeMatch(100) },
        { recipe: fast, match: makeMatch(100) },
      ],
      meta: { page: 1, limit: 24, total: 2, totalPages: 1 },
    });

    const res = await service.assist({ text: '2 potatoes and 1 onion' });

    expect(res.aiAssisted).toBe(true);
    expect(res.parsed).toEqual(parsedPantry);
    expect(res.tip).toBe('Fast Potato wins — parboil the potatoes first.');
    expect(search.byIngredients).toHaveBeenCalledWith(
      expect.objectContaining({ ingredients: ['potato', 'onion'], limit: 24, allowZero: false }),
    );
    // same match %: the faster recipe ranks first with the higher score
    expect(res.results.map((r) => r.recipe.id)).toEqual(['fast', 'slow']);
    expect(res.results[0].totalTimeMin).toBe(15);
    expect(res.results[0].score).toBeGreaterThan(res.results[1].score);
  });

  it('falls back to the deterministic parser when the model call fails', async () => {
    ai.generateObject.mockRejectedValue(new Error('quota exceeded'));
    search.byIngredients.mockResolvedValue({
      items: [{ recipe: fast, match: makeMatch(100) }],
      meta: { page: 1, limit: 24, total: 1, totalPages: 1 },
    });

    const res = await service.assist({ text: '2 potatoes, 1 onion' });

    expect(res.aiAssisted).toBe(false);
    expect(res.parsed).toBeNull();
    expect(res.tip).toBeUndefined();
    expect(search.byIngredients).toHaveBeenCalledWith(
      expect.objectContaining({ ingredients: ['potatoes', 'onion'] }),
    );
    expect(ai.generateText).not.toHaveBeenCalled();
    expect(res.results).toHaveLength(1);
  });

  it('never calls the model when AI is disabled', async () => {
    env.AI_ENABLED = 'false';
    search.byIngredients.mockResolvedValue({
      items: [],
      meta: { page: 1, limit: 24, total: 0, totalPages: 0 },
    });

    const res = await service.assist({ text: 'potato' });

    expect(ai.generateObject).not.toHaveBeenCalled();
    expect(ai.generateText).not.toHaveBeenCalled();
    expect(res.aiAssisted).toBe(false);
    expect(search.byIngredients).toHaveBeenCalledWith(
      expect.objectContaining({ ingredients: ['potato'] }),
    );
  });

  it('never calls the model when no key is configured', async () => {
    env.AI_API_KEY = '';
    search.byIngredients.mockResolvedValue({
      items: [],
      meta: { page: 1, limit: 24, total: 0, totalPages: 0 },
    });

    await service.assist({ text: 'potato' });

    expect(ai.generateObject).not.toHaveBeenCalled();
  });

  it('keeps the results when only the tip call fails', async () => {
    ai.generateObject.mockResolvedValue({ object: parsedPantry });
    ai.generateText.mockRejectedValue(new Error('model exploded'));
    search.byIngredients.mockResolvedValue({
      items: [{ recipe: fast, match: makeMatch(100) }],
      meta: { page: 1, limit: 24, total: 1, totalPages: 1 },
    });

    const res = await service.assist({ text: '2 potatoes and 1 onion' });

    expect(res.aiAssisted).toBe(true);
    expect(res.tip).toBeUndefined();
    expect(res.results).toHaveLength(1);
  });

  it('splits the text itself when the model reports no ingredients', async () => {
    ai.generateObject.mockResolvedValue({
      object: { ingredients: [], maxTimeMin: null, veg: null, note: null },
    });
    search.byIngredients.mockResolvedValue({
      items: [],
      meta: { page: 1, limit: 24, total: 0, totalPages: 0 },
    });

    const res = await service.assist({ text: 'paneer, peas' });

    expect(res.aiAssisted).toBe(true);
    expect(search.byIngredients).toHaveBeenCalledWith(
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
    search.byIngredients.mockResolvedValue({
      items: [],
      meta: { page: 1, limit: 24, total: 0, totalPages: 0 },
    });

    await service.assist({ text: 'something quick and vegetarian' });

    expect(search.byIngredients).toHaveBeenCalledWith(
      expect.objectContaining({ filters: { maxTotalTime: 30, veg: true } }),
    );
  });

  it('answers without results when nothing parses to an ingredient', async () => {
    const res = await service.assist({ text: '  ' });

    expect(res).toMatchObject({ aiAssisted: false, parsed: null, results: [] });
    expect(search.byIngredients).not.toHaveBeenCalled();
  });

  it('caches identical requests for 10 minutes', async () => {
    ai.generateObject.mockResolvedValue({ object: parsedPantry });
    search.byIngredients.mockResolvedValue({
      items: [{ recipe: fast, match: makeMatch(100) }],
      meta: { page: 1, limit: 24, total: 1, totalPages: 1 },
    });

    const first: AssistResponse = await service.assist({ text: '2 potatoes' });
    const second: AssistResponse = await service.assist({ text: '  2 POTATOES ' });

    expect(second).toBe(first);
    expect(search.byIngredients).toHaveBeenCalledTimes(1);
    expect(ai.generateObject).toHaveBeenCalledTimes(1);
  });

  it('separates requests that differ in filters', async () => {
    ai.generateObject.mockResolvedValue({ object: parsedPantry });
    search.byIngredients.mockResolvedValue({
      items: [],
      meta: { page: 1, limit: 24, total: 0, totalPages: 0 },
    });

    await service.assist({ text: 'potato' });
    await service.assist({ text: 'potato', veg: true });

    expect(search.byIngredients).toHaveBeenCalledTimes(2);
  });
});
