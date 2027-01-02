import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiService } from '@nestjs/ai';
import { z } from 'zod';
import type { RecipeSummary } from '../recipes/recipes.service.js';
import { SearchService } from '../search/search.service.js';
import type { MatchResult } from '../search/match.js';
import type { AskKitchenDto } from './dto/ask-kitchen.dto.js';
import { fallbackParse } from './fallback-parse.js';
import { scorePantry } from './score.js';

// ------------------------------------------------------------------ schema

const PantrySchema = z.object({
  ingredients: z
    .array(
      z.object({
        name: z
          .string()
          .min(1)
          .max(60)
          .describe('Food ingredient, lowercase and singular where possible ("potato", never "2 potatoes")'),
        quantity: z.number().nullable().describe('Amount the cook has, or null when unstated'),
        unit: z
          .string()
          .max(20)
          .nullable()
          .describe('Unit of the amount ("cup", "g", "piece"), or null'),
      }),
    )
    .max(25)
    .describe('Food ingredients found in the note; empty array when there are none'),
  maxTimeMin: z
    .number()
    .int()
    .nullable()
    .describe('Cooking time budget in minutes when the cook stated one, else null'),
  veg: z.boolean().nullable().describe('True only when the cook asked for vegetarian food'),
  note: z
    .string()
    .max(200)
    .nullable()
    .describe('One short neutral restatement of what the cook wants, or null'),
});

type ParsedPantry = z.infer<typeof PantrySchema>;

// ---------------------------------------------------------------- responses

export type KitchenMatchMode = 'complete' | 'closest';

export interface AssistResultItem {
  recipe: RecipeSummary;
  match: MatchResult;
  totalTimeMin: number;
  /** Blended pantry score 0–1 (scorePantry). */
  score: number;
}

export interface AssistResponse {
  /** True when the model parsed the note; false on the deterministic fallback. */
  aiAssisted: boolean;
  /** Model's structured reading of the note, or null on the fallback path. */
  parsed: ParsedPantry | null;
  /** Complete matches when available, otherwise closest matches using every input. */
  matchMode: KitchenMatchMode;
  /** Best picks first (max 8). */
  results: AssistResultItem[];
  /** One short "why this + time-saving tip" from the model, when available. */
  tip?: string;
}

// ----------------------------------------------------------------- prompts

const PARSE_INSTRUCTIONS = `You read a cook's free-text note about what is in their kitchen and extract structured data.
Rules:
- ingredients: only food items; lowercase, singular where natural ("potatoes" -> "potato"); drop tools, brands and dish names.
- quantity/unit: only when the note states an amount ("2 cups rice" -> quantity 2, unit "cup"); otherwise null.
- maxTimeMin: total cooking time budget when the cook states one ("under 30 minutes" -> 30); otherwise null.
- veg: true only when the cook explicitly wants vegetarian food.
- note: one short neutral restatement of the request, or null.
- When nothing edible is mentioned, return an empty ingredients array.`;

const TIP_INSTRUCTIONS = `You are RecipeHub's kitchen assistant. You get a cook's note, the ingredients extracted from it, and the top recipe picks the app already computed (title, total time, match percent, missing ingredients).
Reply with exactly 1-2 sentences, at most 45 words, plain text, no markdown, no preamble:
- why the FIRST pick fits this pantry best (fewest missing ingredients, or the fastest), and
- one concrete time-saving cooking tip for cooking it.
If the first pick is a closest match that needs missing ingredients, name the single most important one to buy.`;

const TOP_RESULTS = 8;
const TIP_TOP_PICKS = 3;
const CACHE_TTL_MS = 10 * 60_000;
const CACHE_MAX_ENTRIES = 200;

interface CacheEntry {
  at: number;
  value: AssistResponse;
}

// ----------------------------------------------------------------- service

/** AI Kitchen Assistant (FEATURES C6): free-text pantry in, ranked picks out.
 * Every model failure degrades to the deterministic parser + the existing
 * search ranking, so the endpoint answers even with no key, quota or network. */
@Injectable()
export class KitchenAssistantService {
  private readonly logger = new Logger(KitchenAssistantService.name);
  private readonly cache = new Map<string, CacheEntry>();

  constructor(
    private readonly config: ConfigService,
    private readonly search: SearchService,
    private readonly ai: AiService,
  ) {}

  async assist(dto: AskKitchenDto): Promise<AssistResponse> {
    const cacheKey = this.cacheKey(dto);
    const cached = this.cacheGet(cacheKey);
    if (cached) return cached;

    const parsed = await this.parse(dto.text);
    const names = parsed && parsed.ingredients.length > 0
      ? parsed.ingredients.map((i) => i.name)
      : fallbackParse(dto.text);

    const filters = {
      maxTotalTime: dto.maxTimeMin ?? parsed?.maxTimeMin ?? undefined,
      veg: dto.veg ?? parsed?.veg ?? undefined,
    };
    const ranked =
      names.length > 0
        ? await this.rank(names, filters)
        : { mode: 'complete' as const, results: [] };

    let tip: string | undefined;
    if (parsed && ranked.results.length > 0) {
      tip = await this.explain(dto.text, parsed, ranked.results);
    }

    const response: AssistResponse = {
      aiAssisted: parsed !== null,
      parsed,
      matchMode: ranked.mode,
      results: ranked.results,
      ...(tip ? { tip } : {}),
    };
    this.cacheSet(cacheKey, response);
    return response;
  }

  // ------------------------------------------------------------ model calls

  private async parse(text: string): Promise<ParsedPantry | null> {
    if (!this.enabled) return null;
    try {
      const { object } = await this.ai.generateObject({
        model: 'default',
        label: 'pantry-parse',
        schema: PantrySchema,
        schemaName: 'pantry',
        instructions: PARSE_INSTRUCTIONS,
        prompt: text,
        maxOutputTokens: 600,
      });
      return object;
    } catch (err) {
      this.logger.warn(`pantry parse fell back to text split: ${String(err)}`);
      return null;
    }
  }

  private async explain(
    request: string,
    parsed: ParsedPantry,
    results: AssistResultItem[],
  ): Promise<string | undefined> {
    if (!this.enabled) return undefined;
    try {
      const topPicks = results.slice(0, TIP_TOP_PICKS).map((r) => ({
        title: r.recipe.title,
        totalTimeMin: r.totalTimeMin,
        matchPercent: r.match.percent,
        missing: r.match.missing.slice(0, 5),
      }));
      const { text } = await this.ai.generateText({
        model: 'default',
        label: 'pantry-tip',
        instructions: TIP_INSTRUCTIONS,
        prompt: JSON.stringify({
          request,
          pantry: parsed.ingredients.map((i) => i.name),
          topPicks,
        }),
        maxOutputTokens: 160,
      });
      const tip = text.trim();
      return tip.length > 0 ? tip.slice(0, 400) : undefined;
    } catch (err) {
      this.logger.warn(`pantry tip skipped: ${String(err)}`);
      return undefined;
    }
  }

  // ------------------------------------------------------------- ranking

  private async rank(
    names: string[],
    filters: { maxTotalTime?: number; veg?: boolean },
  ): Promise<{ mode: KitchenMatchMode; results: AssistResultItem[] }> {
    const candidates = await this.search.rankForAssistant({ ingredients: names, filters });
    const scored: AssistResultItem[] = candidates.map(({ recipe, match }) => {
      const totalTimeMin = recipe.prepTimeMin + recipe.cookTimeMin;
      return {
        recipe,
        match,
        totalTimeMin,
        score: scorePantry({
          matchPercent: match.percent,
          totalMin: totalTimeMin,
          ratingAvg: recipe.ratingAvg,
          ratingCount: recipe.ratingCount,
        }),
      };
    });

    const byScore = (a: AssistResultItem, b: AssistResultItem) =>
      b.score - a.score ||
      b.match.percent - a.match.percent ||
      b.recipe.ratingAvg - a.recipe.ratingAvg;

    const complete = scored
      .filter((item) => item.match.missing.length === 0)
      .sort(byScore);
    if (complete.length > 0) {
      return { mode: 'complete', results: complete.slice(0, TOP_RESULTS) };
    }

    const closest = scored
      .filter((item) => item.match.missing.length > 0)
      .sort(
        (a, b) =>
          a.match.missing.length - b.match.missing.length ||
          byScore(a, b),
      )
      .slice(0, TOP_RESULTS);

    return {
      mode: closest.length > 0 ? 'closest' : 'complete',
      results: closest,
    };
  }

  // -------------------------------------------------------------- helpers

  /** Keyed on the request only: parsed-derived filters follow from the text. */
  private get enabled(): boolean {
    if (this.config.get<string>('AI_ENABLED') === 'false') return false;
    return (this.config.get<string>('AI_API_KEY') ?? '').trim().length > 0;
  }

  private cacheKey(dto: AskKitchenDto): string {
    return `${dto.text.trim().toLowerCase()}|${dto.maxTimeMin ?? ''}|${dto.veg ?? ''}`;
  }

  private cacheGet(key: string): AssistResponse | undefined {
    const entry = this.cache.get(key);
    if (!entry) return undefined;
    if (Date.now() - entry.at > CACHE_TTL_MS) {
      this.cache.delete(key);
      return undefined;
    }
    return entry.value;
  }

  private cacheSet(key: string, value: AssistResponse): void {
    if (this.cache.size >= CACHE_MAX_ENTRIES) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    this.cache.set(key, { at: Date.now(), value });
  }
}
