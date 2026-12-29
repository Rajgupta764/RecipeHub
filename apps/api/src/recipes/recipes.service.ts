import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { Visibility } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { User } from '../auth/auth-types.js';
import { WEIGHTED_SCORE_SQL } from '../common/weighted-score.js';
import { CreateRecipeDto, IngredientInputDto } from './dto/create-recipe.dto.js';
import { ListRecipesQueryDto } from './dto/list-recipes.query.js';
import { UpdateRecipeDto } from './dto/update-recipe.dto.js';
import { slugify, slugWithSuffix } from './slug.js';

export interface RecipeSummary {
  id: string;
  slug: string;
  title: string;
  description: string;
  coverImageUrl: string | null;
  prepTimeMin: number;
  cookTimeMin: number;
  servings: number;
  isVeg: boolean;
  likeCount: number;
  commentCount: number;
  ratingAvg: number;
  ratingCount: number;
  visibility: Visibility;
  createdAt: Date;
  author: { id: string; name: string; username: string; avatarUrl: string | null };
  category: { name: string; slug: string };
  cuisine: { name: string; slug: string };
  /** Signed-in viewers, on endpoints that hydrate reaction state. */
  viewerHasLiked?: boolean;
}

export interface RecipeIngredientView {
  id: string;
  ingredientId: string;
  name: string;
  quantity: number;
  unit: string;
  isOptional: boolean;
  isStaple: boolean;
  position: number;
}

export interface RecipeDetail extends RecipeSummary {
  updatedAt: Date;
  ingredients: RecipeIngredientView[];
  instructions: { stepNumber: number; text: string; imageUrl: string | null }[];
  isOwner: boolean;
  /** Signed-in non-owner viewers: are they following the author? */
  isFollowingAuthor?: boolean;
  /** Signed-in viewers (owner included): social state for this recipe (Phase 5). */
  viewerHasLiked?: boolean;
  viewerHasFavorite?: boolean;
  viewerRating?: number | null;
}

export interface Page<T> {
  items: T[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}

export interface SummaryRow {
  id: string;
  slug: string;
  title: string;
  description: string;
  coverImageUrl: string | null;
  prepTimeMin: number;
  cookTimeMin: number;
  servings: number;
  isVeg: boolean;
  likeCount: number;
  commentCount: number;
  ratingCount: number;
  ratingAvg: number;
  visibility: Visibility;
  createdAt: Date;
  authorId: string;
  authorName: string;
  authorUsername: string;
  authorAvatarUrl: string | null;
  categoryName: string;
  categorySlug: string;
  cuisineName: string;
  cuisineSlug: string;
  total: number;
}

export const SUMMARY_SELECT = `
SELECT r.id, r.slug, r.title, r.description,
  r.cover_image_url AS "coverImageUrl",
  r.prep_time_min AS "prepTimeMin", r.cook_time_min AS "cookTimeMin",
  r.servings, r.is_veg AS "isVeg", r.like_count AS "likeCount",
  r.comment_count AS "commentCount", r.rating_count AS "ratingCount",
  CASE WHEN r.rating_count > 0
    THEN ROUND((r.rating_sum::float / r.rating_count)::numeric, 1)::float
    ELSE 0 END AS "ratingAvg",
  r.visibility, r.created_at AS "createdAt",
  u.id AS "authorId", u.name AS "authorName",
  u.username AS "authorUsername", u.avatar_url AS "authorAvatarUrl",
  c.name AS "categoryName", c.slug AS "categorySlug",
  cu.name AS "cuisineName", cu.slug AS "cuisineSlug",
  COUNT(*) OVER()::int AS total
FROM recipes r
JOIN users u ON u.id = r.user_id
JOIN categories c ON c.id = r.category_id
JOIN cuisines cu ON cu.id = r.cuisine_id`;

export function clampPage(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1;
}

export function clampLimit(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 1) return 20;
  return Math.min(50, Math.floor(n));
}

function normalizeIngredientName(name: string): string {
  return name.toLowerCase().trim().replace(/\s+/g, ' ');
}

@Injectable()
export class RecipesService {
  constructor(private readonly prisma: PrismaService) {}

  // ------------------------------------------------------------------ list
  async list(
    query: ListRecipesQueryDto,
    opts: { authorId?: string } = {},
  ): Promise<Page<RecipeSummary>> {
    const page = clampPage(query.page);
    const limit = clampLimit(query.limit);
    const order =
      query.sort === 'popular'
        ? 'r.like_count DESC, r.created_at DESC'
        : query.sort === 'rating'
          ? `${WEIGHTED_SCORE_SQL} DESC, r.created_at DESC`
          : 'r.created_at DESC';
    const rows = await this.prisma.$queryRawUnsafe<SummaryRow[]>(
      `${SUMMARY_SELECT}
       WHERE r.visibility = 'PUBLIC' AND r.deleted_at IS NULL
       ${opts.authorId ? 'AND r.user_id = $3' : ''}
       ORDER BY ${order}
       LIMIT $1 OFFSET $2`,
      limit,
      (page - 1) * limit,
      ...(opts.authorId ? [opts.authorId] : []),
    );
    return {
      items: rows.map(mapSummary),
      meta: { page, limit, total: rows[0]?.total ?? 0, totalPages: Math.ceil((rows[0]?.total ?? 0) / limit) },
    };
  }

  async myRecipes(
    userId: string,
    includePrivate: boolean,
    query: ListRecipesQueryDto,
  ): Promise<Page<RecipeSummary>> {
    const page = clampPage(query.page);
    const limit = clampLimit(query.limit);
    const rows = await this.prisma.$queryRawUnsafe<SummaryRow[]>(
      `${SUMMARY_SELECT}
       WHERE r.user_id = $3 AND r.deleted_at IS NULL
         ${includePrivate ? '' : "AND r.visibility = 'PUBLIC'"}
       ORDER BY r.created_at DESC
       LIMIT $1 OFFSET $2`,
      limit,
      (page - 1) * limit,
      userId,
    );
    return {
      items: rows.map(mapSummary),
      meta: { page, limit, total: rows[0]?.total ?? 0, totalPages: Math.ceil((rows[0]?.total ?? 0) / limit) },
    };
  }

  // ---------------------------------------------------------------- detail
  async getDetail(idOrSlug: string, viewer: User | null): Promise<RecipeDetail> {
    const recipe = await this.prisma.recipe.findFirst({
      where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }], deletedAt: null },
      include: {
        user: { select: { id: true, name: true, username: true, avatarUrl: true } },
        category: { select: { name: true, slug: true } },
        cuisine: { select: { name: true, slug: true } },
        ingredients: {
          orderBy: { position: 'asc' },
          include: { ingredient: { select: { name: true } } },
        },
        instructions: { orderBy: { stepNumber: 'asc' } },
      },
    });
    if (!recipe) throw new NotFoundException('Recipe not found');
    const isOwner = viewer?.id === recipe.userId;
    // Private recipes answer 404 (not 403) to non-owners — no existence leak (FEATURES B5).
    if (recipe.visibility === 'PRIVATE' && !isOwner) {
      throw new NotFoundException('Recipe not found');
    }

    let isFollowingAuthor: boolean | undefined;
    if (viewer && !isOwner) {
      const follow = await this.prisma.follow.findUnique({
        where: { followerId_followingId: { followerId: viewer.id, followingId: recipe.userId } },
        select: { followerId: true },
      });
      isFollowingAuthor = follow !== null;
    }

    let viewerSocial:
      | Pick<RecipeDetail, 'viewerHasLiked' | 'viewerHasFavorite' | 'viewerRating'>
      | undefined;
    if (viewer) {
      const [like, favorite, rating] = await Promise.all([
        this.prisma.like.findUnique({
          where: { userId_recipeId: { userId: viewer.id, recipeId: recipe.id } },
          select: { userId: true },
        }),
        this.prisma.favorite.findUnique({
          where: { userId_recipeId: { userId: viewer.id, recipeId: recipe.id } },
          select: { userId: true },
        }),
        this.prisma.rating.findUnique({
          where: { userId_recipeId: { userId: viewer.id, recipeId: recipe.id } },
          select: { stars: true },
        }),
      ]);
      viewerSocial = {
        viewerHasLiked: like !== null,
        viewerHasFavorite: favorite !== null,
        viewerRating: rating?.stars ?? null,
      };
    }

    const detail: RecipeDetail = {
      ...mapSummary({
        ...recipe,
        ratingAvg:
          recipe.ratingCount > 0
            ? Math.round((recipe.ratingSum / recipe.ratingCount) * 10) / 10
            : 0,
        authorId: recipe.user.id,
        authorName: recipe.user.name,
        authorUsername: recipe.user.username,
        authorAvatarUrl: recipe.user.avatarUrl,
        categoryName: recipe.category.name,
        categorySlug: recipe.category.slug,
        cuisineName: recipe.cuisine.name,
        cuisineSlug: recipe.cuisine.slug,
        total: 0,
      } as unknown as SummaryRow),
      updatedAt: recipe.updatedAt,
      ingredients: recipe.ingredients.map((ri) => ({
        id: ri.id,
        ingredientId: ri.ingredientId,
        name: ri.nameOverride ?? ri.ingredient.name,
        quantity: Number(ri.quantity),
        unit: ri.unit,
        isOptional: ri.isOptional,
        isStaple: ri.isStaple,
        position: ri.position,
      })),
      instructions: recipe.instructions.map((s) => ({
        stepNumber: s.stepNumber,
        text: s.text,
        imageUrl: s.imageUrl,
      })),
      isOwner,
      ...(isFollowingAuthor !== undefined ? { isFollowingAuthor } : {}),
      ...viewerSocial,
    };
    return detail;
  }

  // ---------------------------------------------------------------- create
  async create(userId: string, dto: CreateRecipeDto): Promise<RecipeDetail> {
    const recipe = await this.prisma.$transaction(async (tx) => {
      const ingredientRows: Prisma.RecipeIngredientCreateWithoutRecipeInput[] = [];
      for (const [i, input] of dto.ingredients.entries()) {
        const resolved = await this.resolveIngredient(tx, input);
        ingredientRows.push({
          ingredient: { connect: { id: resolved.ingredientId } },
          nameOverride: resolved.nameOverride,
          quantity: input.quantity,
          unit: input.unit,
          isOptional: input.isOptional ?? false,
          isStaple: resolved.isStaple,
          position: i,
        });
      }

      const base = slugify(dto.title);
      if (!base) throw new BadRequestException('Title must contain letters or numbers');
      let slug = slugWithSuffix(base);
      for (let attempt = 0; attempt < 5; attempt++) {
        const clash = await tx.recipe.findUnique({ where: { slug }, select: { id: true } });
        if (!clash) break;
        slug = slugWithSuffix(base);
      }

      return tx.recipe.create({
        data: {
          userId,
          title: dto.title.trim(),
          slug,
          description: dto.description.trim(),
          prepTimeMin: dto.prepTimeMin,
          cookTimeMin: dto.cookTimeMin,
          servings: dto.servings,
          categoryId: dto.categoryId,
          cuisineId: dto.cuisineId,
          visibility: dto.visibility ?? Visibility.PUBLIC,
          isVeg: dto.isVeg ?? true,
          ingredients: { create: ingredientRows },
          instructions: {
            create: dto.instructions.map((step, i) => ({
              stepNumber: i + 1,
              text: step.text.trim(),
              imageUrl: step.image ?? null,
            })),
          },
        },
      });
    });
    return this.getDetail(recipe.id, { id: userId } as User);
  }

  // ---------------------------------------------------------------- update
  async update(userId: string, id: string, dto: UpdateRecipeDto): Promise<RecipeDetail> {
    const existing = await this.prisma.recipe.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, userId: true },
    });
    if (!existing) throw new NotFoundException('Recipe not found');
    if (existing.userId !== userId) throw new ForbiddenException('Only the author can edit this recipe');

    await this.prisma.$transaction(async (tx) => {
      const data: Prisma.RecipeUpdateInput = {};
      if (dto.title !== undefined) data.title = dto.title.trim();
      if (dto.description !== undefined) data.description = dto.description.trim();
      if (dto.prepTimeMin !== undefined) data.prepTimeMin = dto.prepTimeMin;
      if (dto.cookTimeMin !== undefined) data.cookTimeMin = dto.cookTimeMin;
      if (dto.servings !== undefined) data.servings = dto.servings;
      if (dto.categoryId !== undefined) data.category = { connect: { id: dto.categoryId } };
      if (dto.cuisineId !== undefined) data.cuisine = { connect: { id: dto.cuisineId } };
      if (dto.visibility !== undefined) data.visibility = dto.visibility;
      if (dto.isVeg !== undefined) data.isVeg = dto.isVeg;

      if (dto.ingredients) {
        const rows: Prisma.RecipeIngredientCreateWithoutRecipeInput[] = [];
        for (const [i, input] of dto.ingredients.entries()) {
          const resolved = await this.resolveIngredient(tx, input);
          rows.push({
            ingredient: { connect: { id: resolved.ingredientId } },
            nameOverride: resolved.nameOverride,
            quantity: input.quantity,
            unit: input.unit,
            isOptional: input.isOptional ?? false,
            isStaple: resolved.isStaple,
            position: i,
          });
        }
        await tx.recipeIngredient.deleteMany({ where: { recipeId: id } });
        data.ingredients = { create: rows };
      }

      if (dto.instructions) {
        await tx.instruction.deleteMany({ where: { recipeId: id } });
        data.instructions = {
          create: dto.instructions.map((step, i) => ({
            stepNumber: i + 1,
            text: step.text.trim(),
            imageUrl: step.image ?? null,
          })),
        };
      }

      await tx.recipe.update({ where: { id }, data });
    });

    return this.getDetail(id, { id: userId } as User);
  }

  // ---------------------------------------------------------------- delete
  /** Soft delete; returns the cover URL so the controller can unlink the file. */
  async remove(userId: string, id: string): Promise<{ coverImageUrl: string | null }> {
    const existing = await this.prisma.recipe.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, userId: true, coverImageUrl: true },
    });
    if (!existing) throw new NotFoundException('Recipe not found');
    if (existing.userId !== userId) throw new ForbiddenException('Only the author can delete this recipe');
    await this.prisma.recipe.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
    return { coverImageUrl: existing.coverImageUrl };
  }

  // ---------------------------------------------------------------- cover
  async setCover(
    userId: string,
    id: string,
    filePath: string,
  ): Promise<{ coverImageUrl: string; previousUrl: string | null }> {
    const existing = await this.prisma.recipe.findFirst({
      where: { id, deletedAt: null },
      select: { id: true, userId: true, coverImageUrl: true },
    });
    if (!existing) throw new NotFoundException('Recipe not found');
    if (existing.userId !== userId) throw new ForbiddenException('Only the author can edit this recipe');
    await this.prisma.recipe.update({ where: { id }, data: { coverImageUrl: filePath } });
    return { coverImageUrl: filePath, previousUrl: existing.coverImageUrl };
  }

  // ---------------------------------------------------------------- catalog
  async catalog() {
    const [categories, cuisines, recipeCount, avg] = await Promise.all([
      this.prisma.category.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, slug: true, imageUrl: true } }),
      this.prisma.cuisine.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, slug: true } }),
      this.prisma.recipe.count({ where: { visibility: Visibility.PUBLIC, deletedAt: null } }),
      this.prisma.recipe.aggregate({
        where: { visibility: Visibility.PUBLIC, deletedAt: null },
        _avg: { prepTimeMin: true },
      }),
    ]);
    return {
      categories,
      cuisines,
      stats: {
        recipeCount,
        avgPrepTimeMin: Math.round(avg._avg.prepTimeMin ?? 0),
        cuisineCount: cuisines.length,
      },
    };
  }

  // ------------------------------------------------------- ingredient typeahead
  async searchIngredients(q?: string) {
    const term = q?.trim() ?? '';
    return this.prisma.ingredient.findMany({
      where: term
        ? {
            OR: [
              { name: { contains: term, mode: 'insensitive' } },
              { normalizedName: { contains: term, mode: 'insensitive' } },
              { aliases: { some: { alias: { contains: term, mode: 'insensitive' } } } },
            ],
          }
        : undefined,
      orderBy: [{ isStaple: 'desc' }, { name: 'asc' }],
      take: 20,
      select: { id: true, name: true, isVeg: true, isStaple: true },
    });
  }

  // ---------------------------------------------------------------- internals
  /**
   * Links an input row to the catalog: explicit `ingredientId`, direct name,
   * or alias lookup ("aloo" → Potato). Unknown names create a catalog entry.
   */
  private async resolveIngredient(
    tx: Prisma.TransactionClient,
    input: IngredientInputDto,
  ): Promise<{ ingredientId: string; nameOverride: string | null; isStaple: boolean }> {
    if (input.ingredientId) {
      const ingredient = await tx.ingredient.findUnique({
        where: { id: input.ingredientId },
        select: { id: true, name: true, normalizedName: true, isStaple: true },
      });
      if (!ingredient) throw new BadRequestException('Unknown ingredient');
      const override = input.name?.trim();
      return {
        ingredientId: ingredient.id,
        nameOverride: override && normalizeIngredientName(override) !== ingredient.normalizedName ? override : null,
        isStaple: ingredient.isStaple,
      };
    }

    const rawName = input.name?.trim();
    if (!rawName) throw new BadRequestException('Each ingredient needs an id or a name');
    const normalized = normalizeIngredientName(rawName);

    const direct = await tx.ingredient.findUnique({
      where: { normalizedName: normalized },
      select: { id: true, name: true, isStaple: true },
    });
    const found =
      direct ??
      (
        await tx.ingredientAlias.findUnique({
          where: { alias: normalized },
          include: { ingredient: { select: { id: true, name: true, isStaple: true } } },
        })
      )?.ingredient;

    if (found) {
      return {
        ingredientId: found.id,
        nameOverride: rawName !== found.name ? rawName : null,
        isStaple: found.isStaple,
      };
    }

    const created = await tx.ingredient.create({
      data: { name: rawName.slice(0, 60), normalizedName: normalized.slice(0, 60) },
      select: { id: true, isStaple: true },
    });
    return { ingredientId: created.id, nameOverride: null, isStaple: created.isStaple };
  }
}

export function mapSummary(row: SummaryRow): RecipeSummary {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    coverImageUrl: row.coverImageUrl,
    prepTimeMin: row.prepTimeMin,
    cookTimeMin: row.cookTimeMin,
    servings: row.servings,
    isVeg: row.isVeg,
    likeCount: row.likeCount,
    commentCount: row.commentCount,
    ratingAvg: row.ratingAvg,
    ratingCount: row.ratingCount,
    visibility: row.visibility,
    createdAt: row.createdAt,
    author: {
      id: row.authorId,
      name: row.authorName,
      username: row.authorUsername,
      avatarUrl: row.authorAvatarUrl,
    },
    category: { name: row.categoryName, slug: row.categorySlug },
    cuisine: { name: row.cuisineName, slug: row.cuisineSlug },
  };
}
