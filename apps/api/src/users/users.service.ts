import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { UsersRepository } from './users.repository.js';
import type { User } from '../auth/auth-types.js';
import { UpdateUserDto } from './dto/update-user.dto.js';

export interface ProfileView {
  id: string;
  name: string;
  username: string;
  bio: string | null;
  avatarUrl: string | null;
  interests: string[];
  createdAt: Date;
  followersCount: number;
  followingCount: number;
  /** Recipes arrive in Phase 3; the field exists from day one. */
  recipesCount: number;
  /** Present only when the viewer is the owner. */
  email?: string;
  /** Present for signed-in viewers who are not the owner. */
  isFollowing?: boolean;
}

export interface PopularCookView {
  id: string;
  name: string;
  username: string;
  avatarUrl: string | null;
  recipesCount: number;
  followersCount: number;
  /** Present for signed-in viewers. */
  isFollowing?: boolean;
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UsersRepository,
  ) {}

  async getProfile(username: string, viewer: User | null): Promise<ProfileView> {
    const user = await this.users.findByUsername(username);
    if (!user) throw new NotFoundException('User not found');
    const counts = await this.counts(user.id);
    const isOwner = viewer?.id === user.id;
    const view: ProfileView = {
      id: user.id,
      name: user.name,
      username: user.username,
      bio: user.bio,
      avatarUrl: user.avatarUrl,
      interests: user.interests,
      createdAt: user.createdAt,
      ...counts,
      recipesCount: await this.recipeCount(user.id, isOwner ?? false),
    };
    if (viewer && viewer.id === user.id) view.email = user.email;
    if (viewer && viewer.id !== user.id) {
      const existing = await this.prisma.follow.findUnique({
        where: { followerId_followingId: { followerId: viewer.id, followingId: user.id } },
        select: { followerId: true },
      });
      view.isFollowing = existing !== null;
    }
    return view;
  }

  async getMe(userId: string): Promise<User> {
    const user = await this.users.findById(userId);
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async updateMe(userId: string, dto: UpdateUserDto): Promise<User> {
    const data: { name?: string; bio?: string | null; interests?: string[] } = {};
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.bio !== undefined) data.bio = dto.bio.trim() === '' ? null : dto.bio.trim();
    if (dto.interests !== undefined) data.interests = dto.interests.map((i) => i.trim()).filter(Boolean);
    const user = await this.users.updateProfile(userId, data);
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  async follow(meId: string, targetId: string): Promise<{ following: true; followersCount: number }> {
    await this.ensureNotSelf(meId, targetId);
    await this.ensureExists(targetId);
    await this.prisma.follow.upsert({
      where: { followerId_followingId: { followerId: meId, followingId: targetId } },
      create: { followerId: meId, followingId: targetId },
      update: {},
    });
    return { following: true, followersCount: await this.followerCount(targetId) };
  }

  async unfollow(meId: string, targetId: string): Promise<{ following: false; followersCount: number }> {
    await this.ensureNotSelf(meId, targetId);
    await this.prisma.follow.deleteMany({
      where: { followerId: meId, followingId: targetId },
    });
    return { following: false, followersCount: await this.followerCount(targetId) };
  }

  async setAvatar(userId: string, filePath: string): Promise<{ avatarUrl: string }> {
    const user = await this.users.updateProfile(userId, { avatarUrl: filePath });
    if (!user) throw new NotFoundException('User not found');
    return { avatarUrl: filePath };
  }

  private async ensureNotSelf(meId: string, targetId: string): Promise<void> {
    if (meId === targetId) throw new BadRequestException('You cannot follow yourself');
  }

  private async ensureExists(userId: string): Promise<void> {
    const target = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!target) throw new NotFoundException('User not found');
  }

  private async followerCount(userId: string): Promise<number> {
    return this.prisma.follow.count({ where: { followingId: userId } });
  }

  /** Owners see all their recipes (incl. private); visitors see public only. */
  private async recipeCount(userId: string, isOwner: boolean): Promise<number> {
    return this.prisma.recipe.count({
      where: {
        userId,
        deletedAt: null,
        ...(isOwner ? {} : { visibility: 'PUBLIC' as const }),
      },
    });
  }

  /** Home "Popular home cooks": followers first, then recipe volume (DESIGN §5.1).
   *  Signed-in viewers also get `isFollowing` so follow buttons start in the right state. */
  async popular(viewer: User | null = null): Promise<PopularCookView[]> {
    const [users, recipeCounts, followerCounts] = await Promise.all([
      this.prisma.user.findMany({
        select: { id: true, name: true, username: true, avatarUrl: true },
      }),
      this.prisma.recipe.groupBy({
        by: ['userId'],
        where: { deletedAt: null, visibility: 'PUBLIC' },
        _count: { _all: true },
      }),
      this.prisma.follow.groupBy({
        by: ['followingId'],
        _count: { _all: true },
      }),
    ]);
    const recipesByUser = new Map(recipeCounts.map((r) => [r.userId, r._count._all]));
    const followersByUser = new Map(followerCounts.map((f) => [f.followingId, f._count._all]));
    const top = users
      .map((u) => ({
        ...u,
        recipesCount: recipesByUser.get(u.id) ?? 0,
        followersCount: followersByUser.get(u.id) ?? 0,
      }))
      .filter((u) => u.recipesCount > 0 || u.followersCount > 0)
      .sort((a, b) => b.followersCount - a.followersCount || b.recipesCount - a.recipesCount)
      .slice(0, 6);
    if (!viewer) return top;
    const follows = await this.prisma.follow.findMany({
      where: { followerId: viewer.id, followingId: { in: top.map((u) => u.id) } },
      select: { followingId: true },
    });
    const followed = new Set(follows.map((f) => f.followingId));
    return top.map((u) => ({ ...u, isFollowing: followed.has(u.id) }));
  }

  private async counts(userId: string): Promise<{ followersCount: number; followingCount: number }> {
    const [followersCount, followingCount] = await Promise.all([
      this.prisma.follow.count({ where: { followingId: userId } }),
      this.prisma.follow.count({ where: { followerId: userId } }),
    ]);
    return { followersCount, followingCount };
  }
}
