import { Injectable } from '@nestjs/common';
import { isBasicSpice } from '../ai/pantry-policy.js';
import { weightedScore } from '../common/weighted-score.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  clampLimit,
  clampPage,
  mapSummary,
  SUMMARY_SELECT,
  type Page,
  type RecipeSummary,
  type SummaryRow,
} from '../recipes/recipes.service.js';
import { IngredientResolverService } from './ingredient-resolver.service.js';
import type { SearchFiltersDto, SearchIngredientsDto } from './dto/search-ingredients.dto.js';
import type { TextSearchQueryDto } from './dto/text-search.query.js';
import { computeMatch, type MatchResult } from './match.js';

export interface SearchResultItem {
  recipe: RecipeSummary;
  match: MatchResult;
}

export interface AssistantSearchInput {
  ingredients: string[];
  filters?: SearchFiltersDto;
}

type CandidateRecipe = Prisma.RecipeGetPayload<{
  include: {
    user: { select: { id: true; name: true; username: true; avatarUrl: true } };
    category: { select: { name: true; slug: true } };
    cuisine: { select: { name: true; slug: true } };
    ingredients: {
      include: { ingredient: { select: { name: true; category: true } } };
    };
  };
}>;

interface Scored {
  recipe: CandidateRecipe;
  match: MatchResult;
}

function mapCandidateSummary(recipe: CandidateRecipe): RecipeSummary {
  return {
    id: recipe.id,
    slug: recipe.slug,
    title: recipe.title,
    description: recipe.description,
    coverImageUrl: recipe.coverImageUrl,
    prepTimeMin: recipe.prepTimeMin,
    cookTimeMin: recipe.cookTimeMin,
    servings: recipe.servings,
    isVeg: recipe.isVeg,
    likeCount: recipe.likeCount,
    commentCount: recipe.commentCount,
    ratingAvg:
      recipe.ratingCount > 0
        ? Math.round((recipe.ratingSum / recipe.ratingCount) * 10) / 10
        : 0,
    ratingCount: recipe.ratingCount,
    visibility: recipe.visibility,
    createdAt: recipe.createdAt,
    author: {
      id: recipe.user.id,
      name: recipe.user.name,
      username: recipe.user.username,
      avatarUrl: recipe.user.avatarUrl,
    },
    category: recipe.category,
    cuisine: recipe.cuisine,
  };
}

/** Bayesian weighted score (SCHEMA 4.12) — same formula as recipe lists (D3). */
function weightedRating(recipe: CandidateRecipe): number {
  return weightedScore(recipe.ratingSum, recipe.ratingCount);
}

function totalMin(recipe: CandidateRecipe): number {
  return recipe.prepTimeMin + recipe.cookTimeMin;
}

const comparators: Record<
  'match' | 'time' | 'rating',
  (a: Scored, b: Scored) => number
> = {
  match: (a, b) =>
    b.match.percent - a.match.percent ||
    weightedRating(b.recipe) - weightedRating(a.recipe) ||
    b.recipe.createdAt.getTime() - a.recipe.createdAt.getTime(),
  time: (a, b) =>
    totalMin(a.recipe) - totalMin(b.recipe) ||
    b.match.percent - a.match.percent ||
    b.recipe.createdAt.getTime() - a.recipe.createdAt.getTime(),
  rating: (a, b) =>
    weightedRating(b.recipe) - weightedRating(a.recipe) ||
    b.match.percent - a.match.percent ||
    b.recipe.createdAt.getTime() - a.recipe.createdAt.getTime(),
};

@Injectable()
export class SearchService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly resolver: IngredientResolverService,
  ) {}

  // ------------------------------------------------- ingredient search (C1)
  async byIngredients(dto: SearchIngredientsDto): Promise<Page<SearchResultItem>> {
    const page = clampPage(dto.page);
    const limit = clampLimit(dto.limit);
    const { ids: userIds } = await this.resolver.resolve(dto.ingredients);
    const recipes = await this.loadCandidates(dto.filters);

    const allowZero = dto.allowZero === true;
    const scored: Scored[] = [];
    for (const recipe of recipes) {
      const match = computeMatch(
        recipe.ingredients.map((ri) => ({
          ingredientId: ri.ingredientId,
          name: ri.nameOverride ?? ri.ingredient.name,
          isStaple: ri.isStaple,
          category: ri.ingredient.category,
        })),
        userIds,
      );
      if (!match) continue;
      if (match.percent === 0 && !allowZero) continue;
      scored.push({ recipe, match });
    }

    scored.sort(comparators[dto.sort ?? 'match']);

    const total = scored.length;
    const start = (page - 1) * limit;
    const slice = scored.slice(start, start + limit);
    return {
      items: slice.map(({ recipe, match }) => ({
        recipe: mapCandidateSummary(recipe),
        match,
      })),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async rankForAssistant(input: AssistantSearchInput): Promise<SearchResultItem[]> {
    const { ids: userIds, groups } = await this.resolver.resolveGroups(input.ingredients);
    if (groups.length === 0) return [];

    const recipes = await this.loadCandidates(input.filters);
    const scored: Scored[] = [];
    for (const recipe of recipes) {
      const recipeIngredientIds = new Set(recipe.ingredients.map((ri) => ri.ingredientId));
      const usesEveryInput = groups.every((group) =>
        group.ingredientIds.some((id) => recipeIngredientIds.has(id)),
      );
      if (!usesEveryInput) continue;

      const match = computeMatch(
        recipe.ingredients.map((ri) => ({
          ingredientId: ri.ingredientId,
          name: ri.nameOverride ?? ri.ingredient.name,
          isStaple: ri.isStaple,
          category: ri.ingredient.category,
        })),
        userIds,
        { isAssumed: (ingredient) => isBasicSpice(ingredient.name, ingredient.category) },
      );
      if (!match || match.matched === 0) continue;
      scored.push({ recipe, match });
    }

    scored.sort(comparators.match);
    return scored.map(({ recipe, match }) => ({
      recipe: mapCandidateSummary(recipe),
      match,
    }));
  }

  // ------------------------------------------------------- text search (C4)
  /** ts_rank first; trigram/ILIKE fallback so the typo "pulav" still finds "Veg Pulao". */
  async textSearch(query: TextSearchQueryDto): Promise<Page<RecipeSummary>> {
    const page = clampPage(query.page);
    const limit = clampLimit(query.limit);
    const offset = (page - 1) * limit;
    const q = query.q?.trim() ?? '';
    const base: Prisma.Sql[] = [
      Prisma.sql`r.visibility = 'PUBLIC'`,
      Prisma.sql`r.deleted_at IS NULL`,
      ...this.filterFragments(query),
    ];

    let rows: SummaryRow[];
    if (q) {
      const fts = Prisma.sql`to_tsvector('english', r.title || ' ' || r.description) @@ plainto_tsquery('english', ${q})`;
      const rank = Prisma.sql`ts_rank(to_tsvector('english', r.title || ' ' || r.description), plainto_tsquery('english', ${q}))`;
      rows = await this.prisma.$queryRaw<SummaryRow[]>(Prisma.sql`
        ${Prisma.raw(SUMMARY_SELECT)}
        WHERE ${Prisma.join([...base, fts], ' AND ')}
        ORDER BY ${rank} DESC, r.created_at DESC, r.title ASC
        LIMIT ${limit} OFFSET ${offset}`);

      if (rows.length === 0 && q.length >= 3) {
        rows = await this.prisma.$queryRaw<SummaryRow[]>(Prisma.sql`
          ${Prisma.raw(SUMMARY_SELECT)}
          WHERE ${Prisma.join(
            [
              ...base,
              Prisma.sql`(similarity(r.title, ${q}) > 0.3 OR r.description ILIKE ${`%${q}%`})`,
            ],
            ' AND ',
          )}
          ORDER BY similarity(r.title, ${q}) DESC, r.created_at DESC, r.title ASC
          LIMIT ${limit} OFFSET ${offset}`);
      }
    } else {
      rows = await this.prisma.$queryRaw<SummaryRow[]>(Prisma.sql`
        ${Prisma.raw(SUMMARY_SELECT)}
        WHERE ${Prisma.join(base, ' AND ')}
        ORDER BY r.created_at DESC, r.title ASC
        LIMIT ${limit} OFFSET ${offset}`);
    }

    const total = rows[0]?.total ?? 0;
    return {
      items: rows.map(mapSummary),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  // --------------------------------------------------------------- internals
  private async loadCandidates(filters?: SearchFiltersDto): Promise<CandidateRecipe[]> {
    // Candidates composed in one SQL query (FEATURES C3): visibility +
    // veg/cuisine/category (id or slug) + prep+cook time ceiling.
    const whereParts: Prisma.Sql[] = [
      Prisma.sql`r.visibility = 'PUBLIC'`,
      Prisma.sql`r.deleted_at IS NULL`,
      ...this.filterFragments(filters),
    ];
    const candidateRows = await this.prisma.$queryRaw<{ id: string }[]>(Prisma.sql`
      SELECT r.id FROM recipes r
      JOIN categories c ON c.id = r.category_id
      JOIN cuisines cu ON cu.id = r.cuisine_id
      WHERE ${Prisma.join(whereParts, ' AND ')}`);

    if (candidateRows.length === 0) return [];
    return this.prisma.recipe.findMany({
      where: { id: { in: candidateRows.map((r) => r.id) } },
      include: {
        user: { select: { id: true, name: true, username: true, avatarUrl: true } },
        category: { select: { name: true, slug: true } },
        cuisine: { select: { name: true, slug: true } },
        ingredients: {
          orderBy: { position: 'asc' },
          include: { ingredient: { select: { name: true, category: true } } },
        },
      },
    });
  }

  private filterFragments(filters?: SearchFiltersDto): Prisma.Sql[] {
    const parts: Prisma.Sql[] = [];
    if (!filters) return parts;
    if (filters.veg !== undefined) parts.push(Prisma.sql`r.is_veg = ${filters.veg}`);
    if (filters.cuisine) {
      parts.push(Prisma.sql`(cu.id = ${filters.cuisine} OR cu.slug = ${filters.cuisine})`);
    }
    if (filters.category) {
      parts.push(Prisma.sql`(c.id = ${filters.category} OR c.slug = ${filters.category})`);
    }
    if (filters.maxTotalTime) {
      parts.push(Prisma.sql`(r.prep_time_min + r.cook_time_min) <= ${filters.maxTotalTime}`);
    }
    return parts;
  }
}
