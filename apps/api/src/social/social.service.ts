import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ReviewsService } from '../reviews/reviews.service.js';
import { clampLimit, clampPage, mapSummary, SUMMARY_SELECT } from '../recipes/recipes.service.js';
import type { Page, RecipeSummary, SummaryRow } from '../recipes/recipes.service.js';
import type { CreateCommentDto, UpdateCommentDto } from './dto/create-comment.dto.js';
import type { CreateReportDto } from './dto/create-report.dto.js';
import type { RateRecipeDto } from './dto/rate-recipe.dto.js';

const AUTHOR_SELECT = {
  select: { id: true, name: true, username: true, avatarUrl: true },
} satisfies { select: Prisma.UserSelect };

const RECIPE_BRIEF_SELECT = {
  select: { title: true, slug: true },
} satisfies { select: Prisma.RecipeSelect };

export interface CommentAuthor {
  id: string;
  name: string;
  username: string;
  avatarUrl: string | null;
}

export interface CommentView {
  id: string;
  body: string;
  deleted: boolean;
  parentId: string | null;
  createdAt: Date;
  updatedAt: Date;
  author: CommentAuthor;
  replyCount?: number;
  replies?: CommentView[];
}

export interface AttemptView {
  id: string;
  imageUrl: string;
  note: string | null;
  createdAt: Date;
  author: CommentAuthor;
  recipe?: { title: string; slug: string };
}

export type NotificationType =
  | 'LIKE'
  | 'COMMENT'
  | 'RATING'
  | 'ATTEMPT'
  | 'FOLLOW'
  | 'ORDER_STATUS'
  | 'NEW_ORDER';

export interface NotificationView {
  id: string;
  type: NotificationType;
  actor: { name: string; username: string; avatarUrl: string | null };
  recipe?: { title: string; slug: string };
  order?: { id: string; kitchenName: string; status: string };
  stars?: number;
  createdAt: Date;
}

function mapComment(
  c: {
    id: string;
    body: string;
    parentId: string | null;
    deletedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    user: CommentAuthor;
  },
  extra?: { replyCount?: number; replies?: CommentView[] },
): CommentView {
  return {
    id: c.id,
    body: c.deletedAt ? '[deleted]' : c.body,
    deleted: c.deletedAt !== null,
    parentId: c.parentId,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    author: c.user,
    ...(extra?.replyCount !== undefined ? { replyCount: extra.replyCount } : {}),
    ...(extra?.replies !== undefined ? { replies: extra.replies } : {}),
  };
}

@Injectable()
export class SocialService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reviews?: ReviewsService,
  ) {}

  // ------------------------------------------------------------- visibility
  /** Recipe must exist and be visible to the viewer (private → 404 for others). */
  private async ensureVisibleRecipe(
    idOrSlug: string,
    viewerId?: string,
  ): Promise<{ id: string; userId: string }> {
    const recipe = await this.prisma.recipe.findFirst({
      where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }], deletedAt: null },
      select: { id: true, userId: true, visibility: true },
    });
    if (!recipe) throw new NotFoundException('Recipe not found');
    if (recipe.visibility === 'PRIVATE' && recipe.userId !== viewerId) {
      throw new NotFoundException('Recipe not found');
    }
    return recipe;
  }

  // ------------------------------------------------------------------ likes
  async like(userId: string, idOrSlug: string): Promise<{ liked: boolean; likeCount: number }> {
    const recipe = await this.ensureVisibleRecipe(idOrSlug, userId);
    const likeCount = await this.prisma.$transaction(async (tx) => {
      const created = await tx.like.createMany({
        data: { userId, recipeId: recipe.id },
        skipDuplicates: true,
      });
      if (created.count > 0) {
        await tx.recipe.update({
          where: { id: recipe.id },
          data: { likeCount: { increment: 1 } },
        });
      }
      const row = await tx.recipe.findUniqueOrThrow({
        where: { id: recipe.id },
        select: { likeCount: true },
      });
      return row.likeCount;
    });
    return { liked: true, likeCount };
  }

  async unlike(userId: string, idOrSlug: string): Promise<{ liked: boolean; likeCount: number }> {
    const recipe = await this.ensureVisibleRecipe(idOrSlug, userId);
    const likeCount = await this.prisma.$transaction(async (tx) => {
      const removed = await tx.like.deleteMany({ where: { userId, recipeId: recipe.id } });
      if (removed.count > 0) {
        await tx.recipe.update({
          where: { id: recipe.id },
          data: { likeCount: { decrement: 1 } },
        });
      }
      const row = await tx.recipe.findUniqueOrThrow({
        where: { id: recipe.id },
        select: { likeCount: true },
      });
      return row.likeCount;
    });
    return { liked: false, likeCount };
  }

  // ------------------------------------------------------------- favorites
  async favorite(
    userId: string,
    idOrSlug: string,
  ): Promise<{ favorited: boolean; favoriteCount: number }> {
    const recipe = await this.ensureVisibleRecipe(idOrSlug, userId);
    const favoriteCount = await this.prisma.$transaction(async (tx) => {
      const created = await tx.favorite.createMany({
        data: { userId, recipeId: recipe.id },
        skipDuplicates: true,
      });
      if (created.count > 0) {
        await tx.recipe.update({
          where: { id: recipe.id },
          data: { favoriteCount: { increment: 1 } },
        });
      }
      const row = await tx.recipe.findUniqueOrThrow({
        where: { id: recipe.id },
        select: { favoriteCount: true },
      });
      return row.favoriteCount;
    });
    return { favorited: true, favoriteCount };
  }

  async unfavorite(
    userId: string,
    idOrSlug: string,
  ): Promise<{ favorited: boolean; favoriteCount: number }> {
    const recipe = await this.ensureVisibleRecipe(idOrSlug, userId);
    const favoriteCount = await this.prisma.$transaction(async (tx) => {
      const removed = await tx.favorite.deleteMany({ where: { userId, recipeId: recipe.id } });
      if (removed.count > 0) {
        await tx.recipe.update({
          where: { id: recipe.id },
          data: { favoriteCount: { decrement: 1 } },
        });
      }
      const row = await tx.recipe.findUniqueOrThrow({
        where: { id: recipe.id },
        select: { favoriteCount: true },
      });
      return row.favoriteCount;
    });
    return { favorited: false, favoriteCount };
  }

  /** D4 — paginated saved list; unfavorited/removed recipes disappear. */
  async listFavorites(userId: string, pageRaw?: number, limitRaw?: number): Promise<Page<RecipeSummary>> {
    const page = clampPage(pageRaw);
    const limit = clampLimit(limitRaw);
    const rows = await this.prisma.$queryRawUnsafe<SummaryRow[]>(
      `${SUMMARY_SELECT}
       JOIN favorites fav ON fav.recipe_id = r.id AND fav.user_id = $3
       WHERE r.deleted_at IS NULL AND (r.visibility = 'PUBLIC' OR r.user_id = $3)
       ORDER BY fav.created_at DESC
       LIMIT $1 OFFSET $2`,
      limit,
      (page - 1) * limit,
      userId,
    );
    return {
      items: rows.map(mapSummary),
      meta: {
        page,
        limit,
        total: rows[0]?.total ?? 0,
        totalPages: Math.ceil((rows[0]?.total ?? 0) / limit),
      },
    };
  }

  // ---------------------------------------------------------------- ratings
  async rate(
    userId: string,
    idOrSlug: string,
    dto: RateRecipeDto,
  ): Promise<{ viewerRating: number; ratingAvg: number; ratingCount: number }> {
    const recipe = await this.ensureVisibleRecipe(idOrSlug, userId);
    const { viewerRating, ratingSum, ratingCount } = await this.prisma.$transaction(
      async (tx) => {
        const key = { userId_recipeId: { userId, recipeId: recipe.id } };
        const existing = await tx.rating.findUnique({ where: key });
        if (!existing) {
          await tx.rating.create({
            data: { userId, recipeId: recipe.id, stars: dto.stars, review: dto.review },
          });
          await tx.recipe.update({
            where: { id: recipe.id },
            data: { ratingSum: { increment: dto.stars }, ratingCount: { increment: 1 } },
          });
        } else {
          const delta = dto.stars - existing.stars;
          await tx.rating.update({
            where: key,
            data: {
              stars: dto.stars,
              review: dto.review !== undefined ? dto.review : existing.review,
            },
          });
          if (delta !== 0) {
            await tx.recipe.update({
              where: { id: recipe.id },
              data: { ratingSum: { increment: delta } },
            });
          }
        }
        const row = await tx.recipe.findUniqueOrThrow({
          where: { id: recipe.id },
          select: { ratingSum: true, ratingCount: true },
        });
        return { viewerRating: dto.stars, ratingSum: row.ratingSum, ratingCount: row.ratingCount };
      },
    );
    return {
      viewerRating,
      ratingAvg: ratingCount > 0 ? Math.round((ratingSum / ratingCount) * 10) / 10 : 0,
      ratingCount,
    };
  }

  // --------------------------------------------------------------- comments
  async createComment(
    userId: string,
    idOrSlug: string,
    dto: CreateCommentDto,
  ): Promise<CommentView> {
    const recipe = await this.ensureVisibleRecipe(idOrSlug, userId);
    if (dto.parentId) {
      const parent = await this.prisma.comment.findFirst({
        where: { id: dto.parentId },
        select: { id: true, recipeId: true, parentId: true, deletedAt: true },
      });
      if (!parent || parent.recipeId !== recipe.id) {
        throw new BadRequestException('Parent comment must be on the same recipe');
      }
      if (parent.parentId !== null) {
        throw new BadRequestException('Replies can only be one level deep');
      }
      if (parent.deletedAt) {
        throw new BadRequestException('Cannot reply to a deleted comment');
      }
    }
    const created = await this.prisma.$transaction(async (tx) => {
      const comment = await tx.comment.create({
        data: { userId, recipeId: recipe.id, parentId: dto.parentId, body: dto.body },
        include: { user: AUTHOR_SELECT },
      });
      await tx.recipe.update({
        where: { id: recipe.id },
        data: { commentCount: { increment: 1 } },
      });
      return comment;
    });
    return mapComment(created, { replyCount: 0 });
  }

  /** Newest-first top-level comments; each carries its replies and reply count. */
  async listComments(
    idOrSlug: string,
    pageRaw?: number,
    limitRaw?: number,
    viewerId?: string,
  ): Promise<Page<CommentView>> {
    const recipe = await this.ensureVisibleRecipe(idOrSlug, viewerId);
    const page = clampPage(pageRaw);
    const limit = clampLimit(limitRaw);
    const where = { recipeId: recipe.id, parentId: null } satisfies Prisma.CommentWhereInput;
    const [total, rows] = await Promise.all([
      this.prisma.comment.count({ where }),
      this.prisma.comment.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          user: AUTHOR_SELECT,
          _count: { select: { replies: true } },
          replies: {
            orderBy: { createdAt: 'asc' },
            take: 100,
            include: { user: AUTHOR_SELECT },
          },
        },
      }),
    ]);
    return {
      items: rows.map((c) =>
        mapComment(c, {
          replyCount: c._count.replies,
          replies: c.replies.map((r) => mapComment(r)),
        }),
      ),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async updateComment(
    userId: string,
    commentId: string,
    dto: UpdateCommentDto,
  ): Promise<CommentView> {
    const comment = await this.prisma.comment.findUnique({
      where: { id: commentId },
      include: { user: AUTHOR_SELECT },
    });
    if (!comment || comment.deletedAt) throw new NotFoundException('Comment not found');
    if (comment.userId !== userId) {
      throw new ForbiddenException('You can only edit your own comments');
    }
    const updated = await this.prisma.comment.update({
      where: { id: commentId },
      data: { body: dto.body },
      include: { user: AUTHOR_SELECT },
    });
    return mapComment(updated);
  }

  /** Soft-delete → tombstone body "[deleted]"; commentCount drops by one. */
  async deleteComment(userId: string, commentId: string): Promise<{ deleted: true }> {
    const comment = await this.prisma.comment.findUnique({
      where: { id: commentId },
      select: { id: true, userId: true, recipeId: true, deletedAt: true },
    });
    if (!comment) throw new NotFoundException('Comment not found');
    if (comment.userId !== userId) {
      throw new ForbiddenException('You can only delete your own comments');
    }
    if (comment.deletedAt) return { deleted: true };
    await this.prisma.$transaction(async (tx) => {
      await tx.comment.update({
        where: { id: commentId },
        data: { deletedAt: new Date() },
      });
      await tx.recipe.update({
        where: { id: comment.recipeId },
        data: { commentCount: { decrement: 1 } },
      });
    });
    return { deleted: true };
  }

  // --------------------------------------------------------------- attempts
  async createAttempt(
    userId: string,
    idOrSlug: string,
    imageUrl: string,
    note?: string,
  ): Promise<AttemptView> {
    const recipe = await this.ensureVisibleRecipe(idOrSlug, userId);
    const attempt = await this.prisma.cookedAttempt.create({
      data: { userId, recipeId: recipe.id, imageUrl, note },
      include: { user: AUTHOR_SELECT },
    });
    return { ...mapAttempt(attempt), recipe: undefined };
  }

  async listAttempts(
    idOrSlug: string,
    pageRaw?: number,
    limitRaw?: number,
    viewerId?: string,
  ): Promise<Page<AttemptView>> {
    const recipe = await this.ensureVisibleRecipe(idOrSlug, viewerId);
    const page = clampPage(pageRaw);
    const limit = clampLimit(limitRaw);
    const where = { recipeId: recipe.id } satisfies Prisma.CookedAttemptWhereInput;
    const [total, rows] = await Promise.all([
      this.prisma.cookedAttempt.count({ where }),
      this.prisma.cookedAttempt.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: { user: AUTHOR_SELECT },
      }),
    ]);
    return {
      items: rows.map((a) => mapAttempt(a)),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async deleteAttempt(
    userId: string,
    attemptId: string,
  ): Promise<{ imageUrl: string }> {
    const attempt = await this.prisma.cookedAttempt.findUnique({
      where: { id: attemptId },
      select: { id: true, userId: true, imageUrl: true },
    });
    if (!attempt) throw new NotFoundException('Attempt not found');
    if (attempt.userId !== userId) {
      throw new ForbiddenException('You can only delete your own attempts');
    }
    await this.prisma.cookedAttempt.delete({ where: { id: attemptId } });
    return { imageUrl: attempt.imageUrl };
  }

  /** Profile "Attempts" tab (DESIGN §5.6) — a cook's public I Tried posts. */
  async listUserAttempts(
    username: string,
    pageRaw?: number,
    limitRaw?: number,
  ): Promise<Page<AttemptView>> {
    const user = await this.prisma.user.findUnique({
      where: { username },
      select: { id: true },
    });
    if (!user) throw new NotFoundException('User not found');
    const page = clampPage(pageRaw);
    const limit = clampLimit(limitRaw);
    const where = {
      userId: user.id,
      recipe: { deletedAt: null, visibility: 'PUBLIC' as const },
    } satisfies Prisma.CookedAttemptWhereInput;
    const [total, rows] = await Promise.all([
      this.prisma.cookedAttempt.count({ where }),
      this.prisma.cookedAttempt.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: { user: AUTHOR_SELECT, recipe: RECIPE_BRIEF_SELECT },
      }),
    ]);
    return {
      items: rows.map((a) => mapAttempt(a)),
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  // ---------------------------------------------------------------- reports
  async createReport(userId: string, dto: CreateReportDto): Promise<{ reported: true }> {
    let reviewDishId: string | null = null;
    if (dto.targetType === 'RECIPE') {
      const recipe = await this.prisma.recipe.findFirst({
        where: { id: dto.targetId, deletedAt: null },
        select: { id: true },
      });
      if (!recipe) throw new NotFoundException('Recipe not found');
    } else if (dto.targetType === 'COMMENT') {
      const comment = await this.prisma.comment.findUnique({
        where: { id: dto.targetId },
        select: { id: true },
      });
      if (!comment) throw new NotFoundException('Comment not found');
    } else {
      const review = await this.prisma.dishReview.findUnique({
        where: { id: dto.targetId },
        select: { id: true, dishId: true },
      });
      if (!review) throw new NotFoundException('Dish review not found');
      reviewDishId = review.dishId;
    }
    try {
      await this.prisma.report.create({
        data: { reporterId: userId, targetType: dto.targetType, targetId: dto.targetId, reason: dto.reason },
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') {
        throw new ConflictException('You have already reported this');
      }
      throw error;
    }
    if (reviewDishId) await this.reviews?.refreshDishFlag(reviewDishId);
    return { reported: true };
  }

  // ------------------------------------------------------------------- feed
  /** D5 — public recipes from followed users, newest first; empty when following nobody. */
  async followingFeed(
    userId: string,
    pageRaw?: number,
    limitRaw?: number,
  ): Promise<Page<RecipeSummary>> {
    const page = clampPage(pageRaw);
    const limit = clampLimit(limitRaw);
    const rows = await this.prisma.$queryRawUnsafe<SummaryRow[]>(
      `${SUMMARY_SELECT}
       JOIN follows f ON f.following_id = r.user_id AND f.follower_id = $3
       WHERE r.visibility = 'PUBLIC' AND r.deleted_at IS NULL
       ORDER BY r.created_at DESC
       LIMIT $1 OFFSET $2`,
      limit,
      (page - 1) * limit,
      userId,
    );
    const items = rows.map(mapSummary);
    if (items.length > 0) {
      const liked = await this.prisma.like.findMany({
        where: { userId, recipeId: { in: items.map((item) => item.id) } },
        select: { recipeId: true },
      });
      const likedIds = new Set(liked.map((row) => row.recipeId));
      for (const item of items) {
        item.viewerHasLiked = likedIds.has(item.id);
      }
    }
    return {
      items,
      meta: {
        page,
        limit,
        total: rows[0]?.total ?? 0,
        totalPages: Math.ceil((rows[0]?.total ?? 0) / limit),
      },
    };
  }

  // ---------------------------------------------------------- notifications
  /** DoD — the author sees recent activity on their recipes after login. */
  async notifications(userId: string): Promise<{ items: NotificationView[] }> {
    const actor = AUTHOR_SELECT;
    const recipeBrief = RECIPE_BRIEF_SELECT;
    const mine = { userId, deletedAt: null } satisfies Prisma.RecipeWhereInput;

    const orderActor = {
      select: { name: true, username: true, avatarUrl: true },
    } satisfies { select: Prisma.UserSelect };

    const [likes, comments, ratings, attempts, follows, orderEvents, newOrders] = await Promise.all([
      this.prisma.like.findMany({
        where: { recipe: mine },
        include: { user: actor, recipe: recipeBrief },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
      this.prisma.comment.findMany({
        where: { recipe: mine },
        include: { user: actor, recipe: recipeBrief },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
      this.prisma.rating.findMany({
        where: { recipe: mine },
        include: { user: actor, recipe: recipeBrief },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
      this.prisma.cookedAttempt.findMany({
        where: { recipe: mine },
        include: { user: actor, recipe: recipeBrief },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
      this.prisma.follow.findMany({
        where: { followingId: userId },
        include: { follower: actor },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
      this.prisma.orderStatusEvent.findMany({
        where: { status: { not: 'PLACED' }, order: { userId } },
        select: {
          id: true,
          status: true,
          createdAt: true,
          order: {
            select: {
              id: true,
              kitchen: { select: { name: true, owner: orderActor } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
      this.prisma.orderStatusEvent.findMany({
        where: { status: 'PLACED', order: { kitchen: { ownerId: userId } } },
        select: {
          id: true,
          createdAt: true,
          order: {
            select: {
              id: true,
              user: orderActor,
              kitchen: { select: { name: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
    ]);

    const items: NotificationView[] = [
      ...likes
        .filter((l) => l.user.id !== userId)
        .map((l) => ({
          id: `like:${l.userId}:${l.recipeId}`,
          type: 'LIKE' as const,
          actor: { name: l.user.name, username: l.user.username, avatarUrl: l.user.avatarUrl },
          recipe: l.recipe,
          createdAt: l.createdAt,
        })),
      ...comments
        .filter((c) => c.user.id !== userId)
        .map((c) => ({
          id: `comment:${c.id}`,
          type: 'COMMENT' as const,
          actor: { name: c.user.name, username: c.user.username, avatarUrl: c.user.avatarUrl },
          recipe: c.recipe,
          createdAt: c.createdAt,
        })),
      ...ratings
        .filter((r) => r.user.id !== userId)
        .map((r) => ({
          id: `rating:${r.userId}:${r.recipeId}`,
          type: 'RATING' as const,
          actor: { name: r.user.name, username: r.user.username, avatarUrl: r.user.avatarUrl },
          recipe: r.recipe,
          stars: r.stars,
          createdAt: r.createdAt,
        })),
      ...attempts
        .filter((a) => a.user.id !== userId)
        .map((a) => ({
          id: `attempt:${a.id}`,
          type: 'ATTEMPT' as const,
          actor: { name: a.user.name, username: a.user.username, avatarUrl: a.user.avatarUrl },
          recipe: a.recipe,
          createdAt: a.createdAt,
        })),
      ...follows.map((f) => ({
        id: `follow:${f.followerId}`,
        type: 'FOLLOW' as const,
        actor: { name: f.follower.name, username: f.follower.username, avatarUrl: f.follower.avatarUrl },
        createdAt: f.createdAt,
      })),
      ...orderEvents.map((event) => ({
        id: `order-status:${event.id}`,
        type: 'ORDER_STATUS' as const,
        actor: {
          name: event.order.kitchen.owner.name,
          username: event.order.kitchen.owner.username,
          avatarUrl: event.order.kitchen.owner.avatarUrl,
        },
        order: {
          id: event.order.id,
          kitchenName: event.order.kitchen.name,
          status: event.status,
        },
        createdAt: event.createdAt,
      })),
      ...newOrders.map((event) => ({
        id: `new-order:${event.id}`,
        type: 'NEW_ORDER' as const,
        actor: {
          name: event.order.user.name,
          username: event.order.user.username,
          avatarUrl: event.order.user.avatarUrl,
        },
        order: {
          id: event.order.id,
          kitchenName: event.order.kitchen.name,
          status: 'PLACED',
        },
        createdAt: event.createdAt,
      })),
    ]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 20);

    return { items };
  }
}

function mapAttempt(a: {
  id: string;
  imageUrl: string;
  note: string | null;
  createdAt: Date;
  user: CommentAuthor;
  recipe?: { title: string; slug: string };
}): AttemptView {
  return {
    id: a.id,
    imageUrl: a.imageUrl,
    note: a.note,
    createdAt: a.createdAt,
    author: a.user,
    ...(a.recipe ? { recipe: a.recipe } : {}),
  };
}
