import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { cleanOptional } from '../addresses/address-format.js';
import type { User } from '../auth/auth-types.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateDishReviewDto } from './dto/create-dish-review.dto.js';
import type { ModerateDishReviewDto } from './dto/moderate-dish-review.dto.js';
import type { ReplyDishReviewDto } from './dto/reply-dish-review.dto.js';

const REVIEW_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const MIN_REVIEWS_FOR_FLAG = 5;
const LOW_RATING_THRESHOLD = 2.5;
const REPORT_SPIKE_THRESHOLD = 3;

const PUBLIC_REVIEW_SELECT = {
  id: true,
  orderId: true,
  dishId: true,
  stars: true,
  comment: true,
  ownerReply: true,
  ownerRepliedAt: true,
  createdAt: true,
  user: { select: { name: true, username: true, avatarUrl: true } },
} as const;

const ADMIN_REVIEW_SELECT = {
  id: true,
  orderId: true,
  dishId: true,
  stars: true,
  comment: true,
  ownerReply: true,
  ownerRepliedAt: true,
  status: true,
  moderationNote: true,
  moderatedById: true,
  moderatedAt: true,
  createdAt: true,
  updatedAt: true,
  user: { select: { id: true, name: true, username: true, avatarUrl: true } },
  moderator: { select: { name: true, username: true } },
  dish: {
    select: { id: true, name: true, flaggedForReview: true, flagReason: true, kitchenId: true },
  },
  kitchen: { select: { id: true, name: true, slug: true } },
} satisfies Prisma.DishReviewSelect;

export interface DishRatingSummary {
  ratingAvg: number | null;
  ratingCount: number;
}

@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Verified purchase review: only the order's customer, after DELIVERED, one per dish. */
  async create(user: Pick<User, 'id'>, orderId: string, dto: CreateDishReviewDto) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        userId: true,
        status: true,
        kitchenId: true,
        items: { select: { dishId: true } },
      },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.userId !== user.id) {
      throw new ForbiddenException('You can only review your own orders');
    }
    if (order.status !== 'DELIVERED') {
      throw new BadRequestException('You can review dishes only after the order is delivered');
    }
    if (!order.items.some((item) => item.dishId === dto.dishId)) {
      throw new BadRequestException('This dish was not part of the order');
    }

    let created;
    try {
      created = await this.prisma.dishReview.create({
        data: {
          orderId: order.id,
          dishId: dto.dishId,
          kitchenId: order.kitchenId,
          userId: user.id,
          stars: dto.stars,
          comment: cleanOptional(dto.comment),
        },
        select: PUBLIC_REVIEW_SELECT,
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') {
        throw new ConflictException('You have already reviewed this dish for this order');
      }
      throw error;
    }
    await this.refreshDishFlag(dto.dishId);
    return { ...created, message: 'Review submitted' };
  }

  /** Public visible rating summaries + recent reviews for the kitchen menu. */
  async publicSummaries(dishIds: string[]): Promise<{
    summary: Map<string, DishRatingSummary>;
    reviews: Array<{
      id: string;
      dishId: string;
      stars: number;
      comment: string | null;
      ownerReply: string | null;
      ownerRepliedAt: Date | null;
      createdAt: Date;
      user: { name: string; username: string; avatarUrl: string | null };
    }>;
  }> {
    const summary = new Map<string, DishRatingSummary>();
    if (dishIds.length === 0) return { summary, reviews: [] };

    const [groups, reviews] = await Promise.all([
      this.prisma.dishReview.groupBy({
        by: ['dishId'],
        where: { dishId: { in: dishIds }, status: 'VISIBLE' },
        _avg: { stars: true },
        _count: { _all: true },
      }),
      this.prisma.dishReview.findMany({
        where: { dishId: { in: dishIds }, status: 'VISIBLE' },
        orderBy: { createdAt: 'desc' },
        take: 100,
        select: PUBLIC_REVIEW_SELECT,
      }),
    ]);

    for (const group of groups) {
      summary.set(group.dishId, {
        ratingAvg:
          group._avg.stars !== null ? Math.round(group._avg.stars * 10) / 10 : null,
        ratingCount: group._count._all,
      });
    }
    return { summary, reviews };
  }

  /** Admin moderation queue: flagged dishes, reviews and counts. */
  async adminOverview() {
    const since = new Date(Date.now() - REVIEW_WINDOW_MS);
    const [reviews, flaggedDishes, totalReviews, visibleReviews, hiddenReviews] =
      await Promise.all([
        this.prisma.dishReview.findMany({
          orderBy: { createdAt: 'desc' },
          take: 200,
          select: ADMIN_REVIEW_SELECT,
        }),
        this.prisma.dish.findMany({
          where: { flaggedForReview: true },
          orderBy: [{ flaggedAt: 'desc' }, { name: 'asc' }],
          take: 100,
          select: {
            id: true,
            name: true,
            available: true,
            flagReason: true,
            flaggedAt: true,
            kitchen: { select: { id: true, name: true, slug: true } },
            reviews: {
              where: { status: 'VISIBLE', createdAt: { gte: since } },
              select: { stars: true },
            },
          },
        }),
        this.prisma.dishReview.count(),
        this.prisma.dishReview.count({ where: { status: 'VISIBLE' } }),
        this.prisma.dishReview.count({ where: { status: 'HIDDEN' } }),
      ]);

    return {
      reviews,
      flaggedDishes: flaggedDishes.map(({ reviews: recent, ...dish }) => ({
        ...dish,
        ratingAvg: recent.length
          ? Math.round((recent.reduce((sum, r) => sum + r.stars, 0) / recent.length) * 10) / 10
          : null,
        ratingCount: recent.length,
      })),
      counts: {
        totalReviews,
        visibleReviews,
        hiddenReviews,
        flaggedDishes: flaggedDishes.length,
      },
    };
  }

  /** Kitchen owner — answer a visible review publicly (no delete/edit of the review itself). */
  async reply(
    viewer: Pick<User, 'id' | 'role'>,
    reviewId: string,
    dto: ReplyDishReviewDto,
  ) {
    const review = await this.prisma.dishReview.findUnique({
      where: { id: reviewId },
      select: {
        id: true,
        status: true,
        kitchen: { select: { ownerId: true } },
      },
    });
    if (!review) throw new NotFoundException('Review not found');
    if (review.kitchen.ownerId !== viewer.id) {
      throw new ForbiddenException('Only the kitchen owner can reply to this review');
    }
    if (review.status !== 'VISIBLE') {
      throw new BadRequestException('Hidden reviews cannot be replied to');
    }
    const text = dto.reply.trim();
    if (text.length === 0) throw new BadRequestException('Reply cannot be empty');
    return this.prisma.dishReview.update({
      where: { id: review.id },
      data: { ownerReply: text, ownerRepliedAt: new Date() },
      select: PUBLIC_REVIEW_SELECT,
    });
  }

  /** Admin — hide or restore a dish review and re-evaluate the dish quality flag. */
  async moderate(
    viewer: Pick<User, 'id' | 'role'>,
    reviewId: string,
    dto: ModerateDishReviewDto,
  ) {
    if (viewer.role !== 'ADMIN') throw new ForbiddenException('Admin access required');
    const existing = await this.prisma.dishReview.findUnique({
      where: { id: reviewId },
      select: { id: true, dishId: true, status: true },
    });
    if (!existing) throw new NotFoundException('Review not found');
    const nextStatus = dto.hidden ? 'HIDDEN' : 'VISIBLE';
    if (existing.status === nextStatus) {
      throw new BadRequestException(
        dto.hidden ? 'Review is already hidden' : 'Review is already visible',
      );
    }

    await this.prisma.dishReview.update({
      where: { id: existing.id },
      data: {
        status: nextStatus,
        moderationNote: cleanOptional(dto.note),
        moderatedById: viewer.id,
        moderatedAt: new Date(),
      },
    });
    await this.refreshDishFlag(existing.dishId);
    return this.prisma.dishReview.findUniqueOrThrow({
      where: { id: existing.id },
      select: ADMIN_REVIEW_SELECT,
    });
  }

  /**
   * Auto-flag a dish when verified recent reviews are poor (avg < 2.5 over >= 5 in 30 days)
   * or when three pending reports exist on its visible reviews. Clears once healthy.
   */
  async refreshDishFlag(dishId: string): Promise<void> {
    const dish = await this.prisma.dish.findUnique({
      where: { id: dishId },
      select: { id: true, flaggedForReview: true, flagReason: true },
    });
    if (!dish) return;

    const since = new Date(Date.now() - REVIEW_WINDOW_MS);
    const recent = await this.prisma.dishReview.findMany({
      where: { dishId, status: 'VISIBLE', createdAt: { gte: since } },
      select: { id: true, stars: true },
    });
    const count = recent.length;
    const avg = count > 0 ? recent.reduce((sum, r) => sum + r.stars, 0) / count : null;
    const pendingReports =
      count > 0
        ? await this.prisma.report.count({
            where: {
              targetType: 'DISH_REVIEW',
              targetId: { in: recent.map((r) => r.id) },
              status: 'PENDING',
            },
          })
        : 0;

    const reasons: string[] = [];
    if (avg !== null && count >= MIN_REVIEWS_FOR_FLAG && avg < LOW_RATING_THRESHOLD) {
      reasons.push(`Low rating: ${avg.toFixed(1)}★ from ${count} verified reviews in 30 days`);
    }
    if (pendingReports >= REPORT_SPIKE_THRESHOLD) {
      reasons.push(`${pendingReports} pending reports on its reviews`);
    }

    if (reasons.length === 0) {
      if (dish.flaggedForReview || dish.flagReason !== null) {
        await this.prisma.dish.update({
          where: { id: dishId },
          data: { flaggedForReview: false, flagReason: null, flaggedAt: null },
        });
      }
      return;
    }

    await this.prisma.dish.update({
      where: { id: dishId },
      data: {
        flaggedForReview: true,
        flagReason: reasons.join('; ').slice(0, 300),
        ...(dish.flaggedForReview ? {} : { flaggedAt: new Date() }),
      },
    });
  }
}
