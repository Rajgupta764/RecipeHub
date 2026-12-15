import { NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '../auth/auth-types.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { RecipesService } from './recipes.service.js';
import { slugWithSuffix, slugify } from './slug.js';
import type { CreateRecipeDto } from './dto/create-recipe.dto.js';

function makeRecipe(overrides: Record<string, unknown> = {}) {
  return {
    id: 'rec_1',
    slug: 'veg-pulao-a3f2',
    title: 'Veg Pulao',
    description: 'Rice and vegetables.',
    coverImageUrl: null,
    prepTimeMin: 15,
    cookTimeMin: 25,
    servings: 4,
    isVeg: true,
    likeCount: 0,
    commentCount: 0,
    ratingCount: 0,
    ratingSum: 0,
    visibility: 'PUBLIC',
    deletedAt: null,
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-02'),
    userId: 'user_owner',
    categoryId: 'cat_lunch',
    cuisineId: 'cus_indian',
    user: { id: 'user_owner', name: 'Chef', username: 'chef1', avatarUrl: null },
    category: { name: 'Lunch', slug: 'lunch' },
    cuisine: { name: 'Indian', slug: 'indian' },
    ingredients: [],
    instructions: [],
    ...overrides,
  };
}

const owner = { id: 'user_owner' } as User;
const stranger = { id: 'user_stranger' } as User;

describe('slug helpers', () => {
  it('slugify produces url-safe slugs', () => {
    expect(slugify('Veg Pulao')).toBe('veg-pulao');
    expect(slugify("Grandma's Chocolate-Chip Cookies!")).toBe('grandmas-chocolate-chip-cookies');
    expect(slugify('  spaced   out  ')).toBe('spaced-out');
    expect(slugify('---')).toBe('');
  });

  it('slugWithSuffix appends 4 hex chars', () => {
    expect(slugWithSuffix('veg-pulao')).toMatch(/^veg-pulao-[0-9a-f]{4}$/);
  });
});

describe('RecipesService', () => {
  let service: RecipesService;
  let prisma: {
    $queryRawUnsafe: ReturnType<typeof vi.fn>;
    $transaction: ReturnType<typeof vi.fn>;
    recipe: {
      findFirst: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
    follow: { findUnique: ReturnType<typeof vi.fn> };
    like: { findUnique: ReturnType<typeof vi.fn> };
    favorite: { findUnique: ReturnType<typeof vi.fn> };
    rating: { findUnique: ReturnType<typeof vi.fn> };
  };

  beforeEach(() => {
    prisma = {
      $queryRawUnsafe: vi.fn().mockResolvedValue([]),
      $transaction: vi.fn(),
      recipe: {
        findFirst: vi.fn(),
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      follow: { findUnique: vi.fn().mockResolvedValue(null) },
      like: { findUnique: vi.fn().mockResolvedValue(null) },
      favorite: { findUnique: vi.fn().mockResolvedValue(null) },
      rating: { findUnique: vi.fn().mockResolvedValue(null) },
    };
    service = new RecipesService(prisma as unknown as PrismaService);
  });

  describe('list', () => {
    it('clamps page/limit (max 50) and passes them as LIMIT/OFFSET', async () => {
      await service.list({ page: '99', limit: '999' } as never);
      const [sql, limit, offset] = prisma.$queryRawUnsafe.mock.calls[0];
      expect(sql).toContain('LIMIT $1 OFFSET $2');
      expect(limit).toBe(50);
      expect(offset).toBe((99 - 1) * 50);

      await service.list({ page: '-3', limit: '0' } as never);
      const [, limit2, offset2] = prisma.$queryRawUnsafe.mock.calls[1];
      expect(limit2).toBe(20);
      expect(offset2).toBe(0);
    });

    it('sorts by popularity only when requested', async () => {
      await service.list({ sort: 'popular' } as never);
      expect(prisma.$queryRawUnsafe.mock.calls[0][0]).toContain(
        'r.like_count DESC, r.created_at DESC',
      );

      await service.list({} as never);
      expect(prisma.$queryRawUnsafe.mock.calls[1][0]).toContain('ORDER BY r.created_at DESC');
    });
  });

  describe('getDetail', () => {
    it('404 when missing', async () => {
      prisma.recipe.findFirst.mockResolvedValue(null);
      await expect(service.getDetail('nope', null)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('private recipe: 404 for a stranger, visible to the owner', async () => {
      prisma.recipe.findFirst.mockResolvedValue(makeRecipe({ visibility: 'PRIVATE' }));
      await expect(service.getDetail('veg-pulao-a3f2', stranger)).rejects.toBeInstanceOf(
        NotFoundException,
      );

      const detail = await service.getDetail('veg-pulao-a3f2', owner);
      expect(detail.isOwner).toBe(true);
    });

    it('public recipe: stranger sees isOwner=false and follow state', async () => {
      prisma.recipe.findFirst.mockResolvedValue(makeRecipe());
      prisma.follow.findUnique.mockResolvedValue({ followerId: stranger.id });

      const detail = await service.getDetail('veg-pulao-a3f2', stranger);
      expect(detail.isOwner).toBe(false);
      expect(detail.isFollowingAuthor).toBe(true);
      // Social viewer state (Phase 5): nothing liked/saved/rated yet.
      expect(detail.viewerHasLiked).toBe(false);
      expect(detail.viewerHasFavorite).toBe(false);
      expect(detail.viewerRating).toBeNull();
    });

    it('signed-in viewer social flags reflect likes/favorites/ratings', async () => {
      prisma.recipe.findFirst.mockResolvedValue(makeRecipe());
      prisma.like.findUnique.mockResolvedValue({ userId: stranger.id });
      prisma.favorite.findUnique.mockResolvedValue(null);
      prisma.rating.findUnique.mockResolvedValue({ stars: 4 });

      const detail = await service.getDetail('veg-pulao-a3f2', stranger);
      expect(detail.viewerHasLiked).toBe(true);
      expect(detail.viewerHasFavorite).toBe(false);
      expect(detail.viewerRating).toBe(4);
    });

    it('anonymous viewers get no social flags', async () => {
      prisma.recipe.findFirst.mockResolvedValue(makeRecipe());
      const detail = await service.getDetail('veg-pulao-a3f2', null);
      expect(detail.viewerHasLiked).toBeUndefined();
      expect(detail.viewerHasFavorite).toBeUndefined();
      expect(detail.viewerRating).toBeUndefined();
    });
  });

  describe('update / remove ownership', () => {
    it('update: 404 when missing, 403 for a non-author', async () => {
      prisma.recipe.findFirst.mockResolvedValueOnce(null);
      await expect(service.update(stranger.id, 'rec_1', {})).rejects.toBeInstanceOf(
        NotFoundException,
      );

      prisma.recipe.findFirst.mockResolvedValueOnce({ id: 'rec_1', userId: 'user_owner' });
      await expect(service.update(stranger.id, 'rec_1', {})).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('remove: 403 for a non-author, returns cover URL for the author', async () => {
      prisma.recipe.findFirst.mockResolvedValueOnce({ id: 'rec_1', userId: 'user_owner' });
      await expect(service.remove(stranger.id, 'rec_1')).rejects.toBeInstanceOf(
        ForbiddenException,
      );

      prisma.recipe.findFirst.mockResolvedValueOnce({
        id: 'rec_1',
        userId: 'user_owner',
        coverImageUrl: '/uploads/covers/x.jpg',
      });
      prisma.recipe.update.mockResolvedValue({});
      const res = await service.remove(owner.id, 'rec_1');
      expect(res.coverImageUrl).toBe('/uploads/covers/x.jpg');
      expect(prisma.recipe.update).toHaveBeenCalledWith({
        where: { id: 'rec_1' },
        data: { deletedAt: expect.any(Date) },
      });
    });

    it('setCover: 403 for a non-author', async () => {
      prisma.recipe.findFirst.mockResolvedValue({ id: 'rec_1', userId: 'user_owner' });
      await expect(service.setCover(stranger.id, 'rec_1', '/uploads/covers/y.jpg')).rejects
        .toBeInstanceOf(ForbiddenException);
    });
  });

  describe('create', () => {
    it('rejects a title with no letters or numbers', async () => {
      const dto = { title: '---', ingredients: [], instructions: [] } as unknown as CreateRecipeDto;
      prisma.$transaction.mockImplementation(async (fn: (tx: unknown) => unknown) =>
        fn({
          recipe: { findUnique: vi.fn(), create: vi.fn() },
          ingredient: { findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn() },
          ingredientAlias: { findUnique: vi.fn() },
        }),
      );
      await expect(service.create(owner.id, dto)).rejects.toBeInstanceOf(BadRequestException);
    });
  });
});
