import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { IngredientResolverService } from './ingredient-resolver.service.js';
import type { SearchIngredientsDto } from './dto/search-ingredients.dto.js';
import { SearchService } from './search.service.js';

function makeCandidate(
  id: string,
  overrides: Partial<Record<string, unknown>> = {},
) {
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
    ratingCount: 0,
    ratingSum: 0,
    visibility: 'PUBLIC',
    deletedAt: null,
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-01'),
    userId: 'u1',
    categoryId: 'cat_lunch',
    cuisineId: 'cus_indian',
    user: { id: 'u1', name: 'Chef', username: 'chef', avatarUrl: null },
    category: { name: 'Lunch', slug: 'lunch' },
    cuisine: { name: 'Indian', slug: 'indian' },
    ingredients: [],
    ...overrides,
  };
}

function ingredientRow(ingredientId: string, name: string, isStaple = false) {
  return { ingredientId, nameOverride: null, isStaple, position: 0, ingredient: { name } };
}

describe('SearchService.byIngredients (FEATURES C1–C3)', () => {
  let service: SearchService;
  let prisma: {
    $queryRaw: ReturnType<typeof vi.fn>;
    recipe: { findMany: ReturnType<typeof vi.fn> };
  };
  let resolver: { resolve: ReturnType<typeof vi.fn> };
  let userInputs: string[];

  const baseDto: SearchIngredientsDto = { ingredients: ['potato'] };

  beforeEach(() => {
    prisma = {
      $queryRaw: vi.fn().mockResolvedValue([{ id: 'r1' }, { id: 'r2' }, { id: 'r3' }]),
      recipe: { findMany: vi.fn() },
    };
    resolver = {
      resolve: vi.fn().mockImplementation(() =>
        Promise.resolve({ ids: new Set(userInputs), resolved: [] }),
      ),
    };
    service = new SearchService(
      prisma as unknown as PrismaService,
      resolver as unknown as IngredientResolverService,
    );
  });

  it('scores, sorts by percent desc and omits zero-match recipes by default', async () => {
    userInputs = ['ing_potato', 'ing_onion'];
    prisma.recipe.findMany.mockResolvedValue([
      makeCandidate('r1', {
        // 2/4 = 50%
        ingredients: [
          ingredientRow('ing_potato', 'Potato'),
          ingredientRow('ing_onion', 'Onion'),
          ingredientRow('ing_rice', 'Rice'),
          ingredientRow('ing_tomato', 'Tomato'),
        ],
      }),
      makeCandidate('r2', {
        // 2/2 = 100%
        ingredients: [ingredientRow('ing_potato', 'Potato'), ingredientRow('ing_onion', 'Onion')],
      }),
      makeCandidate('r3', {
        // 0/2 = 0% → dropped
        ingredients: [ingredientRow('ing_rice', 'Rice'), ingredientRow('ing_tomato', 'Tomato')],
      }),
    ]);

    const result = await service.byIngredients(baseDto);
    expect(result.items.map((i) => i.recipe.id)).toEqual(['r2', 'r1']);
    expect(result.items[0].match).toMatchObject({ percent: 100, matched: 2, total: 2 });
    expect(result.items[1].match).toMatchObject({ percent: 50, missing: ['Rice', 'Tomato'] });
    expect(result.meta).toMatchObject({ page: 1, limit: 20, total: 2, totalPages: 1 });
  });

  it('includes zero-match recipes only when allowZero is set', async () => {
    userInputs = ['ing_saffron'];
    prisma.recipe.findMany.mockResolvedValue([
      makeCandidate('r1', { ingredients: [ingredientRow('ing_rice', 'Rice')] }),
    ]);

    const without = await service.byIngredients(baseDto);
    expect(without.items).toHaveLength(0);

    const withZero = await service.byIngredients({ ...baseDto, allowZero: true });
    expect(withZero.items).toHaveLength(1);
    expect(withZero.items[0].match.percent).toBe(0);
  });

  it('excludes staples-only recipes even with allowZero (unscorable)', async () => {
    userInputs = ['ing_salt'];
    prisma.recipe.findMany.mockResolvedValue([
      makeCandidate('r1', { ingredients: [ingredientRow('ing_salt', 'Salt', true)] }),
    ]);
    const result = await service.byIngredients({ ...baseDto, allowZero: true });
    expect(result.items).toHaveLength(0);
  });

  it('sorts by time and rating when asked', async () => {
    userInputs = ['ing_potato'];
    prisma.recipe.findMany.mockResolvedValue([
      makeCandidate('slow', {
        prepTimeMin: 60,
        cookTimeMin: 60,
        ingredients: [ingredientRow('ing_potato', 'Potato')],
      }),
      makeCandidate('fast', {
        prepTimeMin: 5,
        cookTimeMin: 5,
        ingredients: [ingredientRow('ing_potato', 'Potato')],
      }),
      makeCandidate('starred', {
        ratingCount: 10,
        ratingSum: 45,
        ingredients: [ingredientRow('ing_potato', 'Potato')],
      }),
    ]);

    const byTime = await service.byIngredients({ ...baseDto, sort: 'time' });
    expect(byTime.items.map((i) => i.recipe.id)).toEqual(['fast', 'starred', 'slow']);

    const byRating = await service.byIngredients({ ...baseDto, sort: 'rating' });
    expect(byRating.items[0].recipe.id).toBe('starred');
  });

  it('paginates with stable meta', async () => {
    userInputs = ['ing_potato'];
    prisma.recipe.findMany.mockResolvedValue(
      Array.from({ length: 3 }, (_, i) =>
        makeCandidate(`r${i}`, {
          createdAt: new Date(Date.UTC(2026, 0, i + 1)),
          ingredients: [ingredientRow('ing_potato', 'Potato')],
        }),
      ),
    );

    const first = await service.byIngredients({ ...baseDto, limit: 2, page: 1 });
    expect(first.items.map((i) => i.recipe.id)).toEqual(['r2', 'r1']);
    expect(first.meta).toMatchObject({ page: 1, limit: 2, total: 3, totalPages: 2 });

    const second = await service.byIngredients({ ...baseDto, limit: 2, page: 2 });
    expect(second.items.map((i) => i.recipe.id)).toEqual(['r0']);
    expect(second.meta).toMatchObject({ page: 2, total: 3, totalPages: 2 });
  });

  it('answers an empty candidate set without touching findMany', async () => {
    userInputs = ['ing_potato'];
    prisma.$queryRaw.mockResolvedValue([]);
    const result = await service.byIngredients(baseDto);
    expect(result.items).toEqual([]);
    expect(result.meta.total).toBe(0);
    expect(prisma.recipe.findMany).not.toHaveBeenCalled();
  });
});
