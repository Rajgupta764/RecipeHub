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

function ingredientRow(
  ingredientId: string,
  name: string,
  isStaple = false,
  category?: string | null,
) {
  return {
    ingredientId,
    nameOverride: null,
    isStaple,
    position: 0,
    ingredient: { name, category },
  };
}

describe('SearchService.byIngredients (FEATURES C1–C3)', () => {
  let service: SearchService;
  let prisma: {
    $queryRaw: ReturnType<typeof vi.fn>;
    recipe: { findMany: ReturnType<typeof vi.fn> };
  };
  let resolver: {
    resolve: ReturnType<typeof vi.fn>;
    resolveGroups: ReturnType<typeof vi.fn>;
  };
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
      resolveGroups: vi.fn(),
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

describe('SearchService.rankForAssistant', () => {
  let service: SearchService;
  let prisma: {
    $queryRaw: ReturnType<typeof vi.fn>;
    recipe: { findMany: ReturnType<typeof vi.fn> };
  };
  let resolver: {
    resolve: ReturnType<typeof vi.fn>;
    resolveGroups: ReturnType<typeof vi.fn>;
  };

  const groups = [
    {
      input: 'rice',
      ingredientIds: ['ing_rice', 'ing_basmati'],
      names: ['Rice', 'Basmati Rice'],
    },
    {
      input: 'chicken',
      ingredientIds: ['ing_chicken'],
      names: ['Chicken'],
    },
  ];

  beforeEach(() => {
    prisma = {
      $queryRaw: vi.fn().mockResolvedValue([{ id: 'biryani' }, { id: 'pulao' }]),
      recipe: { findMany: vi.fn() },
    };
    resolver = {
      resolve: vi.fn(),
      resolveGroups: vi.fn().mockResolvedValue({
        ids: new Set(['ing_rice', 'ing_basmati', 'ing_chicken']),
        groups,
      }),
    };
    service = new SearchService(
      prisma as unknown as PrismaService,
      resolver as unknown as IngredientResolverService,
    );
  });

  it('returns only recipes using every entered ingredient, with assumed spices ignored', async () => {
    const biryani = makeCandidate('biryani', {
      ingredients: [
        ingredientRow('ing_basmati', 'Basmati Rice'),
        ingredientRow('ing_chicken', 'Chicken'),
        ingredientRow('ing_yogurt', 'Yogurt'),
        ingredientRow('ing_cumin', 'Cumin', false, 'Spice'),
        ingredientRow('ing_salt', 'Salt', true, 'Spice'),
      ],
    });
    const pulao = makeCandidate('pulao', {
      ingredients: [
        ingredientRow('ing_rice', 'Rice'),
        ingredientRow('ing_cumin', 'Cumin', false, 'Spice'),
      ],
    });
    const omelette = makeCandidate('omelette', {
      ingredients: [ingredientRow('ing_egg', 'Egg')],
    });
    prisma.recipe.findMany.mockResolvedValue([biryani, pulao, omelette]);

    const results = await service.rankForAssistant({
      ingredients: ['rice', 'chicken'],
    });

    expect(results.map((r) => r.recipe.id)).toEqual(['biryani']);
    expect(results[0].match).toMatchObject({
      matched: 2,
      total: 3,
      percent: 67,
      missing: ['Yogurt'],
    });
    expect(prisma.recipe.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({
          ingredients: expect.objectContaining({
            include: { ingredient: { select: { name: true, category: true } } },
          }),
        }),
      }),
    );
  });

  it('keeps closest recipes that use every input and does not cap the list', async () => {
    const recipes = Array.from({ length: 30 }, (_, i) =>
      makeCandidate(`r${i}`, {
        ingredients: [
          ingredientRow('ing_rice', 'Rice'),
          ingredientRow('ing_chicken', 'Chicken'),
          ...Array.from({ length: 6 }, (_, j) =>
            ingredientRow(`ing_extra_${i}_${j}`, `Extra ${i} ${j}`),
          ),
        ],
      }),
    );
    prisma.recipe.findMany.mockResolvedValue(recipes);

    const results = await service.rankForAssistant({
      ingredients: ['rice', 'chicken'],
    });

    expect(results).toHaveLength(30);
    expect(results[0].match.missing).toHaveLength(6);
  });

  it('excludes recipes whose only matched ingredients are assumed or staples', async () => {
    resolver.resolveGroups.mockResolvedValue({
      ids: new Set(['ing_cumin']),
      groups: [{ input: 'cumin', ingredientIds: ['ing_cumin'], names: ['Cumin'] }],
    });
    prisma.recipe.findMany.mockResolvedValue([
      makeCandidate('spiced', {
        ingredients: [
          ingredientRow('ing_cumin', 'Cumin', false, 'Spice'),
          ingredientRow('ing_salt', 'Salt', true, 'Spice'),
        ],
      }),
    ]);

    const results = await service.rankForAssistant({ ingredients: ['cumin'] });

    expect(results).toEqual([]);
  });

  it('returns nothing without querying when no input resolves', async () => {
    resolver.resolveGroups.mockResolvedValue({ ids: new Set(), groups: [] });

    const results = await service.rankForAssistant({ ingredients: ['xyzzy'] });

    expect(results).toEqual([]);
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
    expect(prisma.recipe.findMany).not.toHaveBeenCalled();
  });

  it('passes assistant filters to candidate loading', async () => {
    prisma.recipe.findMany.mockResolvedValue([]);

    await service.rankForAssistant({
      ingredients: ['rice', 'chicken'],
      filters: { maxTotalTime: 30, veg: true },
    });

    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
  });
});
