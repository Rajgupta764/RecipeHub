import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { IngredientResolverService } from './ingredient-resolver.service.js';

describe('IngredientResolverService (ROADMAP 4.2)', () => {
  let service: IngredientResolverService;
  let prisma: {
    ingredient: { findUnique: ReturnType<typeof vi.fn> };
    ingredientAlias: { findUnique: ReturnType<typeof vi.fn> };
    $queryRaw: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    prisma = {
      ingredient: { findUnique: vi.fn() },
      ingredientAlias: { findUnique: vi.fn() },
      $queryRaw: vi.fn().mockResolvedValue([]),
    };
    service = new IngredientResolverService(prisma as unknown as PrismaService);
  });

  it('resolves an explicit catalog id', async () => {
    prisma.ingredient.findUnique.mockResolvedValue({ id: 'ing_potato', name: 'Potato' });
    const { ids, resolved } = await service.resolve(['ing_potato']);
    expect(ids).toEqual(new Set(['ing_potato']));
    expect(resolved[0]).toMatchObject({ input: 'ing_potato', via: 'id' });
  });

  it('resolves exact names case/space-insensitively', async () => {
    prisma.ingredient.findUnique.mockImplementation(({ where }: { where: Record<string, unknown> }) =>
      Promise.resolve(
        'normalizedName' in where && where.normalizedName === 'sweet potato'
          ? { id: 'ing_sweet_potato', name: 'Sweet Potato' }
          : null,
      ),
    );
    const { ids, resolved } = await service.resolve(['  Sweet   Potato ']);
    expect(ids).toEqual(new Set(['ing_sweet_potato']));
    expect(resolved[0].via).toBe('name');
    expect(prisma.ingredientAlias.findUnique).not.toHaveBeenCalled();
  });

  it('resolves aliases — "aloo" → Potato (FR-3.2)', async () => {
    prisma.ingredient.findUnique.mockResolvedValue(null);
    prisma.ingredientAlias.findUnique.mockResolvedValue({
      ingredientId: 'ing_potato',
      ingredient: { name: 'Potato' },
    });
    const { ids, resolved } = await service.resolve(['aloo']);
    expect(ids).toEqual(new Set(['ing_potato']));
    expect(resolved[0]).toMatchObject({ name: 'Potato', via: 'alias' });
  });

  it('falls back to trigram similarity when exact + alias miss', async () => {
    prisma.ingredient.findUnique.mockResolvedValue(null);
    prisma.ingredientAlias.findUnique.mockResolvedValue(null);
    prisma.$queryRaw.mockResolvedValue([{ id: 'ing_potato', name: 'Potato' }]);

    const { ids, resolved } = await service.resolve(['pootatoe']);
    expect(ids).toEqual(new Set(['ing_potato']));
    expect(resolved[0].via).toBe('fuzzy');
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
  });

  it('ignores unresolvable inputs instead of failing', async () => {
    prisma.ingredient.findUnique.mockResolvedValue(null);
    prisma.ingredientAlias.findUnique.mockResolvedValue(null);
    const { ids, resolved } = await service.resolve(['xyzzy-unknown', '']);
    expect(ids.size).toBe(0);
    expect(resolved).toEqual([]);
  });

  it('deduplicates inputs that resolve to the same ingredient', async () => {
    prisma.ingredient.findUnique.mockImplementation(({ where }: { where: Record<string, unknown> }) =>
      Promise.resolve(
        where.id === 'ing_potato' || where.normalizedName === 'potato'
          ? { id: 'ing_potato', name: 'Potato' }
          : null,
      ),
    );
    const { ids } = await service.resolve(['ing_potato', 'potato', 'Potato']);
    expect(ids).toEqual(new Set(['ing_potato']));
  });

  describe('resolveGroups', () => {
    beforeEach(() => {
      prisma.ingredient.findUnique.mockImplementation(({ where }: { where: Record<string, unknown> }) =>
        Promise.resolve(
          where.normalizedName === 'rice'
            ? { id: 'ing_rice', name: 'Rice' }
            : where.normalizedName === 'basmati rice'
              ? { id: 'ing_basmati', name: 'Basmati Rice' }
              : null,
        ),
      );
    });

    it('expands rice into both Rice and Basmati Rice', async () => {
      const { ids, groups } = await service.resolveGroups(['rice']);

      expect(ids).toEqual(new Set(['ing_rice', 'ing_basmati']));
      expect(groups).toEqual([
        {
          input: 'rice',
          ingredientIds: ['ing_rice', 'ing_basmati'],
          names: ['Rice', 'Basmati Rice'],
        },
      ]);
    });

    it('expands basmati rice back to Rice as well', async () => {
      const { groups } = await service.resolveGroups(['basmati rice']);

      expect(groups[0].ingredientIds).toEqual(['ing_basmati', 'ing_rice']);
    });

    it('deduplicates equivalent variant groups', async () => {
      const { groups } = await service.resolveGroups(['rice', 'basmati rice']);

      expect(groups).toHaveLength(1);
    });

    it('skips a missing variant and keeps unresolvable inputs out', async () => {
      prisma.ingredient.findUnique.mockImplementation(({ where }: { where: Record<string, unknown> }) =>
        Promise.resolve(
          where.normalizedName === 'rice'
            ? { id: 'ing_rice', name: 'Rice' }
            : null,
        ),
      );

      const { groups } = await service.resolveGroups(['rice', 'xyzzy-unknown']);

      expect(groups).toEqual([
        { input: 'rice', ingredientIds: ['ing_rice'], names: ['Rice'] },
      ]);
    });
  });
});
