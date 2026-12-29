import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { User } from '../auth/auth-types.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { ReviewsService } from '../reviews/reviews.service.js';
import { SocialService } from './social.service.js';

const me = { id: 'user_me' } as User;
const authorId = 'user_author';

function makeTx() {
  return {
    like: { createMany: vi.fn().mockResolvedValue({ count: 1 }), deleteMany: vi.fn().mockResolvedValue({ count: 1 }) },
    favorite: { createMany: vi.fn().mockResolvedValue({ count: 1 }), deleteMany: vi.fn().mockResolvedValue({ count: 1 }) },
    rating: {
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn(),
      update: vi.fn(),
    },
    comment: {
      create: vi.fn(),
      update: vi.fn(),
    },
    recipe: {
      update: vi.fn(),
      findUniqueOrThrow: vi.fn().mockResolvedValue({
        likeCount: 1,
        favoriteCount: 1,
        ratingSum: 5,
        ratingCount: 1,
      }),
    },
  };
}

describe('SocialService', () => {
  let service: SocialService;
  let tx: ReturnType<typeof makeTx>;
  let prisma: {
    $queryRawUnsafe: ReturnType<typeof vi.fn>;
    $transaction: ReturnType<typeof vi.fn>;
    recipe: { findFirst: ReturnType<typeof vi.fn>; findUnique: ReturnType<typeof vi.fn> };
    like: { findMany: ReturnType<typeof vi.fn> };
    comment: {
      findMany: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
    rating: { findMany: ReturnType<typeof vi.fn>; findUnique: ReturnType<typeof vi.fn> };
    cookedAttempt: {
      findMany: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
    };
    follow: { findMany: ReturnType<typeof vi.fn> };
    user: { findUnique: ReturnType<typeof vi.fn> };
    report: { create: ReturnType<typeof vi.fn> };
    dishReview: { findUnique: ReturnType<typeof vi.fn> };
  };

  beforeEach(() => {
    tx = makeTx();
    prisma = {
      recipe: {
        findFirst: vi.fn().mockResolvedValue({ id: 'rec_1', userId: authorId, visibility: 'PUBLIC' }),
        findUnique: vi.fn(),
      },
      like: { findMany: vi.fn().mockResolvedValue([]) },
      comment: { findMany: vi.fn().mockResolvedValue([]), findFirst: vi.fn(), findUnique: vi.fn(), count: vi.fn().mockResolvedValue(0), update: vi.fn() },
      rating: { findMany: vi.fn().mockResolvedValue([]), findUnique: vi.fn() },
      cookedAttempt: { findMany: vi.fn().mockResolvedValue([]), findUnique: vi.fn(), create: vi.fn(), count: vi.fn().mockResolvedValue(0) },
      follow: { findMany: vi.fn().mockResolvedValue([]) },
      user: { findUnique: vi.fn().mockResolvedValue({ username: 'me' }) },
      report: { create: vi.fn() },
      dishReview: { findUnique: vi.fn() },
      $queryRawUnsafe: vi.fn().mockResolvedValue([]),
      $transaction: vi.fn(async (cb: (t: unknown) => Promise<unknown>) => cb(tx)),
    };
    service = new SocialService(prisma as unknown as PrismaService);
  });

  // ------------------------------------------------------------------ likes
  describe('like / unlike (D1, FR-4.11)', () => {
    it('first like increments the counter transactionally', async () => {
      const result = await service.like(me.id, 'rec_1');
      expect(result).toEqual({ liked: true, likeCount: 1 });
      expect(tx.like.createMany).toHaveBeenCalledWith({
        data: { userId: 'user_me', recipeId: 'rec_1' },
        skipDuplicates: true,
      });
      expect(tx.recipe.update).toHaveBeenCalledWith({
        where: { id: 'rec_1' },
        data: { likeCount: { increment: 1 } },
      });
    });

    it('duplicate like is idempotent: no second increment', async () => {
      tx.like.createMany.mockResolvedValue({ count: 0 });
      const result = await service.like(me.id, 'rec_1');
      expect(result.liked).toBe(true);
      expect(tx.recipe.update).not.toHaveBeenCalled();
    });

    it('unlike decrements only when a row was removed', async () => {
      tx.like.deleteMany.mockResolvedValue({ count: 1 });
      const result = await service.unlike(me.id, 'rec_1');
      expect(result).toEqual({ liked: false, likeCount: 1 });
      expect(tx.recipe.update).toHaveBeenCalledWith({
        where: { id: 'rec_1' },
        data: { likeCount: { decrement: 1 } },
      });

      tx.like.deleteMany.mockResolvedValue({ count: 0 });
      tx.recipe.update.mockClear();
      await service.unlike(me.id, 'rec_1');
      expect(tx.recipe.update).not.toHaveBeenCalled();
    });

    it('private recipes 404 for non-owners', async () => {
      prisma.recipe.findFirst.mockResolvedValue({
        id: 'rec_priv',
        userId: authorId,
        visibility: 'PRIVATE',
      });
      await expect(service.like(me.id, 'rec_priv')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('missing recipe 404s', async () => {
      prisma.recipe.findFirst.mockResolvedValue(null);
      await expect(service.like(me.id, 'nope')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  // ---------------------------------------------------------------- ratings
  describe('rate (D3, FR-4.4)', () => {
    it('first rating inserts and bumps both counters', async () => {
      const result = await service.rate(me.id, 'rec_1', { stars: 5 });
      expect(tx.rating.create).toHaveBeenCalled();
      expect(tx.recipe.update).toHaveBeenCalledWith({
        where: { id: 'rec_1' },
        data: { ratingSum: { increment: 5 }, ratingCount: { increment: 1 } },
      });
      expect(result).toEqual({ viewerRating: 5, ratingAvg: 5, ratingCount: 1 });
    });

    it('re-rating applies only the star delta, never a second row', async () => {
      tx.rating.findUnique.mockResolvedValue({ stars: 5, review: 'great' });
      tx.recipe.findUniqueOrThrow.mockResolvedValue({ ratingSum: 3, ratingCount: 1 });
      const result = await service.rate(me.id, 'rec_1', { stars: 3 });
      expect(tx.rating.create).not.toHaveBeenCalled();
      expect(tx.rating.update).toHaveBeenCalledWith({
        where: { userId_recipeId: { userId: 'user_me', recipeId: 'rec_1' } },
        data: { stars: 3, review: 'great' },
      });
      expect(tx.recipe.update).toHaveBeenCalledWith({
        where: { id: 'rec_1' },
        data: { ratingSum: { increment: -2 } },
      });
      expect(result.viewerRating).toBe(3);
      expect(result.ratingCount).toBe(1);
    });

    it('re-rating the same stars does not touch ratingSum', async () => {
      tx.rating.findUnique.mockResolvedValue({ stars: 4, review: null });
      await service.rate(me.id, 'rec_1', { stars: 4 });
      expect(tx.recipe.update).not.toHaveBeenCalled();
    });
  });

  // --------------------------------------------------------------- comments
  describe('comments (D2, FR-4.2–4.3)', () => {
    it('rejects replies to replies (one level only)', async () => {
      prisma.comment.findFirst.mockResolvedValue({
        id: 'c_parent',
        recipeId: 'rec_1',
        parentId: 'c_grandparent',
        deletedAt: null,
      });
      await expect(
        service.createComment(me.id, 'rec_1', { body: 'hi', parentId: 'c_parent' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects a parent from another recipe', async () => {
      prisma.comment.findFirst.mockResolvedValue({
        id: 'c_other',
        recipeId: 'rec_other',
        parentId: null,
        deletedAt: null,
      });
      await expect(
        service.createComment(me.id, 'rec_1', { body: 'hi', parentId: 'c_other' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('rejects replying to a tombstoned comment', async () => {
      prisma.comment.findFirst.mockResolvedValue({
        id: 'c_gone',
        recipeId: 'rec_1',
        parentId: null,
        deletedAt: new Date(),
      });
      await expect(
        service.createComment(me.id, 'rec_1', { body: 'hi', parentId: 'c_gone' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('only the owner can edit', async () => {
      prisma.comment.findUnique.mockResolvedValue({
        id: 'c_1',
        userId: 'someone_else',
        recipeId: 'rec_1',
        parentId: null,
        deletedAt: null,
        body: 'original',
        createdAt: new Date(),
        updatedAt: new Date(),
        user: { id: 'x', name: 'X', username: 'x', avatarUrl: null },
      });
      await expect(
        service.updateComment(me.id, 'c_1', { body: 'edited' }),
      ).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('only the owner can delete; tombstones are idempotent', async () => {
      prisma.comment.findUnique.mockResolvedValue({
        id: 'c_1',
        userId: 'someone_else',
        recipeId: 'rec_1',
        deletedAt: null,
      });
      await expect(service.deleteComment(me.id, 'c_1')).rejects.toBeInstanceOf(ForbiddenException);

      prisma.comment.findUnique.mockResolvedValue({
        id: 'c_1',
        userId: 'user_me',
        recipeId: 'rec_1',
        deletedAt: new Date(),
      });
      await expect(service.deleteComment(me.id, 'c_1')).resolves.toEqual({ deleted: true });
      expect(tx.recipe.update).not.toHaveBeenCalled();
    });
  });

  // ---------------------------------------------------------------- reports
  describe('reports (D8)', () => {
    it('unknown recipe target 404s', async () => {
      prisma.recipe.findFirst.mockResolvedValue(null);
      await expect(
        service.createReport(me.id, { targetType: 'RECIPE', targetId: 'nope', reason: 'spam' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('duplicate report becomes a 409 conflict', async () => {
      prisma.recipe.findFirst.mockResolvedValue({ id: 'rec_1' });
      prisma.report.create.mockRejectedValue({ code: 'P2002' });
      await expect(
        service.createReport(me.id, { targetType: 'RECIPE', targetId: 'rec_1', reason: 'spam' }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('accepts a valid report', async () => {
      prisma.recipe.findFirst.mockResolvedValue({ id: 'rec_1' });
      await expect(
        service.createReport(me.id, { targetType: 'RECIPE', targetId: 'rec_1', reason: 'spam' }),
      ).resolves.toEqual({ reported: true });
    });

    it('404s an unknown dish review report target', async () => {
      prisma.dishReview.findUnique.mockResolvedValue(null);
      await expect(
        service.createReport(me.id, { targetType: 'DISH_REVIEW', targetId: 'missing', reason: 'fake' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('refreshes a dish quality flag after reporting its review', async () => {
      const reviews = { refreshDishFlag: vi.fn().mockResolvedValue(undefined) };
      const withReviews = new SocialService(
        prisma as unknown as PrismaService,
        reviews as unknown as ReviewsService,
      );
      prisma.dishReview.findUnique.mockResolvedValue({ id: 'rev_1', dishId: 'dish_1' });
      await expect(
        withReviews.createReport(me.id, { targetType: 'DISH_REVIEW', targetId: 'rev_1', reason: 'fake' }),
      ).resolves.toEqual({ reported: true });
      expect(reviews.refreshDishFlag).toHaveBeenCalledWith('dish_1');
    });
  });

  // ------------------------------------------------------------------- feed
  describe('followingFeed (D5)', () => {
    it('runs a public-recipes query scoped to followed cooks', async () => {
      await service.followingFeed(me.id, 2, 10);
      const [sql, limit, offset, followerId] = prisma.$queryRawUnsafe.mock.calls[0];
      expect(sql).toContain('JOIN follows f');
      expect(sql).toContain("r.visibility = 'PUBLIC'");
      expect(limit).toBe(10);
      expect(offset).toBe(10);
      expect(followerId).toBe('user_me');
    });

    it('returns an empty page when following nobody', async () => {
      const page = await service.followingFeed(me.id);
      expect(page.items).toEqual([]);
      expect(page.meta.total).toBe(0);
      expect(prisma.like.findMany).not.toHaveBeenCalled();
    });

    it('hydrates viewerHasLiked for the recipes on the page', async () => {
      prisma.$queryRawUnsafe.mockResolvedValueOnce([
        {
          id: 'rec_1',
          slug: 'masala-omelette',
          title: 'Masala Omelette',
          description: 'Breakfast',
          coverImageUrl: null,
          prepTimeMin: 5,
          cookTimeMin: 10,
          servings: 2,
          isVeg: true,
          likeCount: 3,
          commentCount: 0,
          ratingCount: 0,
          ratingAvg: 0,
          visibility: 'PUBLIC',
          createdAt: new Date('2026-01-01T00:00:00Z'),
          authorId: authorId,
          authorName: 'Author',
          authorUsername: 'author',
          authorAvatarUrl: null,
          categoryName: 'Breakfast',
          categorySlug: 'breakfast',
          cuisineName: 'Indian',
          cuisineSlug: 'indian',
          total: 1,
        },
      ]);
      prisma.like.findMany.mockResolvedValueOnce([{ recipeId: 'rec_1' }]);

      const page = await service.followingFeed(me.id);

      expect(page.items[0].viewerHasLiked).toBe(true);
      expect(prisma.like.findMany).toHaveBeenCalledWith({
        where: { userId: me.id, recipeId: { in: ['rec_1'] } },
        select: { recipeId: true },
      });
    });
  });
});
