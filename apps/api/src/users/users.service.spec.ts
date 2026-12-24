import { BadRequestException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UsersService } from './users.service.js';
import type { UsersRepository } from './users.repository.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { User } from '../auth/auth-types.js';

describe('UsersService', () => {
  let prisma: {
    follow: {
      upsert: ReturnType<typeof vi.fn>;
      deleteMany: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
      groupBy: ReturnType<typeof vi.fn>;
    };
    user: { findUnique: ReturnType<typeof vi.fn>; findMany: ReturnType<typeof vi.fn> };
    recipe: { count: ReturnType<typeof vi.fn>; groupBy: ReturnType<typeof vi.fn> };
  };
  let repo: {
    findByUsername: ReturnType<typeof vi.fn>;
    findById: ReturnType<typeof vi.fn>;
    updateProfile: ReturnType<typeof vi.fn>;
  };
  let service: UsersService;

  const me = 'user-me';
  const other = 'user-other';

  beforeEach(() => {
    prisma = {
      follow: {
        upsert: vi.fn(),
        deleteMany: vi.fn(),
        count: vi.fn(),
        findMany: vi.fn(),
        groupBy: vi.fn(),
      },
      user: { findUnique: vi.fn(), findMany: vi.fn() },
      recipe: { count: vi.fn().mockResolvedValue(0), groupBy: vi.fn() },
    };
    repo = {
      findByUsername: vi.fn(),
      findById: vi.fn(),
      updateProfile: vi.fn(),
    };
    service = new UsersService(
      prisma as unknown as PrismaService,
      repo as unknown as UsersRepository,
    );
  });

  describe('follow', () => {
    it('refuses to follow yourself with 400', async () => {
      await expect(service.follow(me, me)).rejects.toThrow(BadRequestException);
      expect(prisma.follow.upsert).not.toHaveBeenCalled();
    });

    it('404s when the target does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.follow(me, 'ghost')).rejects.toThrow(NotFoundException);
    });

    it('upserts the follow and returns the new count', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: other });
      prisma.follow.count.mockResolvedValue(3);

      const result = await service.follow(me, other);

      expect(prisma.follow.upsert).toHaveBeenCalledWith({
        where: { followerId_followingId: { followerId: me, followingId: other } },
        create: { followerId: me, followingId: other },
        update: {},
      });
      expect(result).toEqual({ following: true, followersCount: 3 });
    });

    it('unfollow is idempotent: deleteMany matches nothing, count 0', async () => {
      prisma.follow.deleteMany.mockResolvedValue({ count: 0 });
      prisma.follow.count.mockResolvedValue(0);

      const result = await service.unfollow(me, other);

      expect(result).toEqual({ following: false, followersCount: 0 });
    });
  });

  describe('getProfile', () => {
    it('404s for an unknown username', async () => {
      repo.findByUsername.mockResolvedValue(null);

      await expect(service.getProfile('ghost', null)).rejects.toThrow(NotFoundException);
    });

    it('never exposes email to another viewer', async () => {
      repo.findByUsername.mockResolvedValue({
        id: other,
        name: 'Other',
        username: 'other',
        email: 'other@example.com',
        bio: null,
        avatarUrl: null,
        interests: [],
        role: 'USER',
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      prisma.follow.count.mockResolvedValue(0);

      const view = await service.getProfile('other', null);

      expect(view.email).toBeUndefined();
      expect(view.username).toBe('other');
      expect(view).toHaveProperty('followersCount');
      expect(view).toHaveProperty('recipesCount', 0);
    });

    it('includes email when the viewer is the owner', async () => {
      const owner = {
        id: me,
        name: 'Me',
        username: 'me',
        email: 'me@example.com',
        bio: null,
        avatarUrl: null,
        interests: [],
        role: 'USER' as const,
        isBanned: false,
        banReason: null,
        bannedAt: null,
        emailVerifiedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      repo.findByUsername.mockResolvedValue(owner);
      prisma.follow.count.mockResolvedValue(0);

      const view = await service.getProfile('me', owner);

      expect(view.email).toBe('me@example.com');
    });
  });

  describe('popular', () => {
    const cook = { id: 'u1', name: 'A', username: 'a', avatarUrl: null };

    beforeEach(() => {
      prisma.user.findMany.mockResolvedValue([cook]);
      prisma.recipe.groupBy.mockResolvedValue([{ userId: 'u1', _count: { _all: 2 } }]);
      prisma.follow.groupBy.mockResolvedValue([]);
      prisma.follow.findMany.mockResolvedValue([]);
    });

    it('anonymous viewer gets cooks with no isFollowing field', async () => {
      const list = await service.popular(null);

      expect(list).toHaveLength(1);
      expect(list[0]).toMatchObject({ id: 'u1', recipesCount: 2, followersCount: 0 });
      expect(list[0]).not.toHaveProperty('isFollowing');
      expect(prisma.follow.findMany).not.toHaveBeenCalled();
    });

    it('signed-in viewer gets isFollowing=true for cooks they follow', async () => {
      prisma.follow.findMany.mockResolvedValue([{ followingId: 'u1' }]);

      const list = await service.popular({ id: me } as unknown as User);

      expect(list[0].isFollowing).toBe(true);
      expect(prisma.follow.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { followerId: me, followingId: { in: ['u1'] } },
        }),
      );
    });

    it('signed-in viewer gets isFollowing=false for cooks they do not follow', async () => {
      const list = await service.popular({ id: me } as unknown as User);

      expect(list[0].isFollowing).toBe(false);
    });

    it('includes accounts with no recipes and no followers so new users are followable', async () => {
      prisma.user.findMany.mockResolvedValue([
        { id: 'u1', name: 'A', username: 'a', avatarUrl: null },
        { id: 'u2', name: 'B', username: 'b', avatarUrl: null },
      ]);
      prisma.recipe.groupBy.mockResolvedValue([{ userId: 'u1', _count: { _all: 2 } }]);
      prisma.follow.groupBy.mockResolvedValue([]);

      const list = await service.popular(null);

      expect(list.map((u) => u.id)).toEqual(['u1', 'u2']);
      expect(list[1]).toMatchObject({ recipesCount: 0, followersCount: 0 });
    });
  });
});
