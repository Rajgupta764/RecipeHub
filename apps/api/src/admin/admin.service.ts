import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { User } from '../auth/auth-types.js';
import { cleanOptional } from '../addresses/address-format.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ReviewsService } from '../reviews/reviews.service.js';
import type { BanUserDto } from './dto/ban-user.dto.js';

const ADMIN_USER_SELECT = {
  id: true,
  name: true,
  username: true,
  email: true,
  avatarUrl: true,
  role: true,
  isBanned: true,
  banReason: true,
  bannedAt: true,
  createdAt: true,
  _count: {
    select: {
      recipes: true,
      kitchens: true,
      orders: true,
    },
  },
} as const;

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reviews: ReviewsService,
  ) {}

  async stats() {
    const [
      users,
      bannedUsers,
      kitchens,
      pendingKitchens,
      openKitchens,
      dishes,
      orders,
      activeOrders,
      delivered,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { isBanned: true } }),
      this.prisma.kitchen.count(),
      this.prisma.kitchen.count({ where: { status: 'PENDING' } }),
      this.prisma.kitchen.count({ where: { status: 'APPROVED', isOpen: true } }),
      this.prisma.dish.count(),
      this.prisma.order.count(),
      this.prisma.order.count({
        where: { status: { notIn: ['DELIVERED', 'CANCELLED'] } },
      }),
      this.prisma.order.aggregate({
        where: { status: 'DELIVERED' },
        _sum: { totalCents: true },
      }),
    ]);
    return {
      users,
      bannedUsers,
      kitchens,
      pendingKitchens,
      openKitchens,
      dishes,
      orders,
      activeOrders,
      deliveredRevenueCents: delivered._sum.totalCents ?? 0,
    };
  }

  async listUsers() {
    const users = await this.prisma.user.findMany({
      orderBy: [{ createdAt: 'desc' }],
      take: 200,
      select: ADMIN_USER_SELECT,
    });
    return users.map(({ _count, ...user }) => ({
      ...user,
      recipesCount: _count.recipes,
      kitchensCount: _count.kitchens,
      ordersCount: _count.orders,
    }));
  }

  async setRole(viewer: Pick<User, 'id' | 'role'>, userId: string, role: 'USER' | 'ADMIN') {
    if (viewer.role !== 'ADMIN') throw new ForbiddenException('Admin access required');
    const target = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true },
    });
    if (!target) throw new NotFoundException('User not found');
    if (target.id === viewer.id) {
      throw new BadRequestException('You cannot change your own role');
    }
    if (target.role === 'ADMIN' && role === 'USER') await this.assertAnotherAdmin(target.id);

    return this.userView(
      await this.prisma.user.update({
        where: { id: userId },
        data: { role },
        select: ADMIN_USER_SELECT,
      }),
    );
  }

  async setBanned(viewer: Pick<User, 'id' | 'role'>, userId: string, dto: BanUserDto) {
    if (viewer.role !== 'ADMIN') throw new ForbiddenException('Admin access required');
    const target = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, role: true },
    });
    if (!target) throw new NotFoundException('User not found');
    if (target.id === viewer.id) {
      throw new BadRequestException('You cannot ban your own account');
    }
    if (dto.banned && target.role === 'ADMIN') await this.assertAnotherAdmin(target.id);

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: dto.banned
        ? {
            isBanned: true,
            banReason: cleanOptional(dto.reason),
            bannedAt: new Date(),
          }
        : { isBanned: false, banReason: null, bannedAt: null },
      select: ADMIN_USER_SELECT,
    });
    if (dto.banned) {
      await this.prisma.refreshToken.updateMany({
        where: { userId, revoked: false },
        data: { revoked: true },
      });
    }
    return this.userView(updated);
  }

  private userView(row: {
    _count: { recipes: number; kitchens: number; orders: number };
  } & Record<string, unknown>) {
    const { _count, ...user } = row;
    return {
      ...user,
      recipesCount: _count.recipes,
      kitchensCount: _count.kitchens,
      ordersCount: _count.orders,
    };
  }

  /** Admin — unified moderation queue with readable target summaries. */
  async listReports() {
    const reports = await this.prisma.report.findMany({
      orderBy: { createdAt: 'desc' },
      take: 200,
      select: {
        id: true,
        targetType: true,
        targetId: true,
        reason: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        reporter: { select: { id: true, name: true, username: true } },
      },
    });
    const idsFor = (type: 'RECIPE' | 'COMMENT' | 'DISH_REVIEW') =>
      reports.filter((report) => report.targetType === type).map((report) => report.targetId);
    const [recipes, comments, reviews] = await Promise.all([
      this.prisma.recipe.findMany({
        where: { id: { in: idsFor('RECIPE') } },
        select: { id: true, title: true, slug: true },
      }),
      this.prisma.comment.findMany({
        where: { id: { in: idsFor('COMMENT') } },
        select: {
          id: true,
          body: true,
          deletedAt: true,
          recipe: { select: { title: true, slug: true } },
        },
      }),
      this.prisma.dishReview.findMany({
        where: { id: { in: idsFor('DISH_REVIEW') } },
        select: {
          id: true,
          stars: true,
          comment: true,
          status: true,
          dish: {
            select: {
              name: true,
              kitchen: { select: { name: true, slug: true } },
            },
          },
        },
      }),
    ]);
    const recipeMap = new Map(recipes.map((recipe) => [recipe.id, recipe]));
    const commentMap = new Map(comments.map((comment) => [comment.id, comment]));
    const reviewMap = new Map(reviews.map((review) => [review.id, review]));

    return reports.map((report) => {
      let targetSummary = 'Deleted target';
      let kitchenSlug: string | null = null;
      let targetStatus: string | null = null;
      if (report.targetType === 'RECIPE') {
        const recipe = recipeMap.get(report.targetId);
        if (recipe) targetSummary = `Recipe: ${recipe.title}`;
      } else if (report.targetType === 'COMMENT') {
        const comment = commentMap.get(report.targetId);
        if (comment) {
          targetSummary = `Comment on ${comment.recipe.title}: ${
            comment.deletedAt ? '[deleted]' : comment.body
          }`;
        }
      } else {
        const review = reviewMap.get(report.targetId);
        if (review) {
          targetStatus = review.status;
          kitchenSlug = review.dish.kitchen.slug;
          targetSummary = `Dish review: ${review.stars}★ — ${review.dish.name} at ${review.dish.kitchen.name}${
            review.comment ? ` — ${review.comment}` : ''
          }`;
        }
      }
      return {
        ...report,
        targetSummary: targetSummary.slice(0, 300),
        targetStatus,
        kitchenSlug,
      };
    });
  }

  /** Admin — triage a report; resolving a review report re-evaluates the dish flag. */
  async setReportStatus(
    viewer: Pick<User, 'id' | 'role'>,
    reportId: string,
    status: 'REVIEWED' | 'RESOLVED' | 'DISMISSED',
  ) {
    if (viewer.role !== 'ADMIN') throw new ForbiddenException('Admin access required');
    const existing = await this.prisma.report.findUnique({
      where: { id: reportId },
      select: { id: true, targetType: true, targetId: true, status: true },
    });
    if (!existing) throw new NotFoundException('Report not found');
    if (existing.status === status) {
      throw new BadRequestException('Report already has this status');
    }
    const updated = await this.prisma.report.update({
      where: { id: existing.id },
      data: { status },
      select: {
        id: true,
        targetType: true,
        targetId: true,
        reason: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    if (existing.targetType === 'DISH_REVIEW') {
      const review = await this.prisma.dishReview.findUnique({
        where: { id: existing.targetId },
        select: { dishId: true },
      });
      if (review) await this.reviews.refreshDishFlag(review.dishId);
    }
    return updated;
  }

  /** Prevents removing or banning the final admin account. */
  private async assertAnotherAdmin(targetId: string) {
    const otherAdmins = await this.prisma.user.count({
      where: { role: 'ADMIN', id: { not: targetId } },
    });
    if (otherAdmins === 0) throw new BadRequestException('At least one admin is required');
  }
}
