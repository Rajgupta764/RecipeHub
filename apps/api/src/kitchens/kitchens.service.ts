import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Prisma } from '../generated/prisma/client.js';
import type { User } from '../auth/auth-types.js';
import { cleanOptional } from '../addresses/address-format.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ReviewsService } from '../reviews/reviews.service.js';
import type { CreateDishDto } from './dto/create-dish.dto.js';
import type { CreateKitchenDto } from './dto/create-kitchen.dto.js';
import type { UpdateDishDto } from './dto/update-dish.dto.js';
import type { UpdateKitchenDto } from './dto/update-kitchen.dto.js';

const DISH_SELECT = {
  id: true,
  name: true,
  description: true,
  category: true,
  priceCents: true,
  prepTimeMin: true,
  isVeg: true,
  available: true,
  imageUrl: true,
} as const;

const DISH_MANAGE_SELECT = {
  ...DISH_SELECT,
  flaggedForReview: true,
  flagReason: true,
  flaggedAt: true,
} as const;

const KITCHEN_BASE_SELECT = {
  id: true,
  slug: true,
  name: true,
  area: true,
  tagline: true,
  imageUrl: true,
  isOpen: true,
  owner: { select: { username: true, name: true } },
} as const;

const KITCHEN_MANAGE_SELECT = {
  ...KITCHEN_BASE_SELECT,
  status: true,
  reviewNote: true,
  reviewedAt: true,
  dishes: {
    orderBy: [{ category: 'asc' }, { name: 'asc' }],
    select: DISH_MANAGE_SELECT,
  },
} satisfies Prisma.KitchenSelect;

export interface DishView {
  id: string;
  name: string;
  description: string | null;
  category: string;
  priceCents: number;
  prepTimeMin: number;
  isVeg: boolean;
  available: boolean;
  imageUrl: string | null;
}

type Viewer = Pick<User, 'id' | 'role'>;

function cleanImageUrl(value: string | null | undefined): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  if (!/^(https?:\/\/|\/uploads\/)/.test(trimmed)) {
    throw new BadRequestException('imageUrl must be an http(s) URL or an uploaded image path');
  }
  return trimmed;
}

function slugify(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return slug || 'cloud-kitchen';
}

/** P9 — cloud kitchens: public list + menu, owner/admin management. */
@Injectable()
export class KitchensService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reviews: ReviewsService,
  ) {}

  /** Public list — open kitchens first, each with live dish count + "from" price. */
  async list() {
    const kitchens = await this.prisma.kitchen.findMany({
      where: { status: 'APPROVED' },
      orderBy: [{ isOpen: 'desc' }, { name: 'asc' }],
      select: {
        ...KITCHEN_BASE_SELECT,
        dishes: { where: { available: true }, select: { priceCents: true } },
      },
    });
    return kitchens.map(({ dishes, ...kitchen }) => ({
      ...kitchen,
      dishCount: dishes.length,
      minPriceCents: dishes.length ? Math.min(...dishes.map((d) => d.priceCents)) : null,
    }));
  }

  /** Public detail — the kitchen plus its currently available menu. */
  async detail(slug: string) {
    const kitchen = await this.prisma.kitchen.findFirst({
      where: { slug, status: 'APPROVED' },
      select: {
        ...KITCHEN_BASE_SELECT,
        dishes: {
          where: { available: true },
          orderBy: [{ category: 'asc' }, { name: 'asc' }],
          select: DISH_SELECT,
        },
      },
    });
    if (!kitchen) throw new NotFoundException('Kitchen not found');
    const { dishes, ...rest } = kitchen;
    const { summary, reviews } = await this.reviews.publicSummaries(dishes.map((d) => d.id));
    const dishNames = new Map(dishes.map((d) => [d.id, d.name]));
    return {
      kitchen: {
        ...rest,
        dishCount: dishes.length,
        minPriceCents: dishes.length ? Math.min(...dishes.map((d) => d.priceCents)) : null,
      },
      dishes: dishes.map((dish) => ({
        ...dish,
        ratingAvg: summary.get(dish.id)?.ratingAvg ?? null,
        ratingCount: summary.get(dish.id)?.ratingCount ?? 0,
      })),
      reviews: reviews.map((review) => ({
        ...review,
        dishName: dishNames.get(review.dishId) ?? 'Dish',
      })),
    };
  }

  /** Owner — kitchens owned by the current user with the full menu. */
  async mine(ownerId: string) {
    return this.prisma.kitchen.findMany({
      where: { ownerId },
      orderBy: { name: 'asc' },
      select: KITCHEN_MANAGE_SELECT,
    });
  }

  /** Any signed-in user opens a new kitchen (starts pending review and closed). */
  async createKitchen(owner: Viewer, dto: CreateKitchenDto) {
    const name = dto.name.trim();
    const base = slugify(name);
    let slug = base;
    for (let attempt = 2; attempt <= 50; attempt += 1) {
      const taken = await this.prisma.kitchen.findUnique({
        where: { slug },
        select: { id: true },
      });
      if (!taken) break;
      slug = `${base}-${attempt}`.slice(0, 80);
    }
    if (await this.prisma.kitchen.findUnique({ where: { slug }, select: { id: true } })) {
      slug = `${base.slice(0, 71)}-${randomUUID().slice(0, 8)}`;
    }

    return this.prisma.kitchen.create({
      data: {
        ownerId: owner.id,
        name,
        slug,
        area: dto.area.trim(),
        tagline: cleanOptional(dto.tagline),
        imageUrl: cleanImageUrl(dto.imageUrl),
        isOpen: false,
        status: 'PENDING',
      },
      select: KITCHEN_MANAGE_SELECT,
    });
  }

  /** Admin — every kitchen with its complete menu (incl. unavailable dishes). */
  async adminList() {
    return this.prisma.kitchen.findMany({
      orderBy: [{ status: 'asc' }, { isOpen: 'desc' }, { name: 'asc' }],
      select: {
        ...KITCHEN_BASE_SELECT,
        ownerId: true,
        status: true,
        reviewNote: true,
        reviewedAt: true,
        dishes: {
          orderBy: [{ category: 'asc' }, { name: 'asc' }],
          select: DISH_MANAGE_SELECT,
        },
      },
    });
  }

  /** Throws 404 when the kitchen does not exist and 403 when the viewer cannot manage it. */
  async assertCanManage(
    viewer: Viewer,
    kitchenId: string,
  ): Promise<{ id: string; ownerId: string; status: 'PENDING' | 'APPROVED' | 'REJECTED' }> {
    const kitchen = await this.prisma.kitchen.findUnique({
      where: { id: kitchenId },
      select: { id: true, ownerId: true, status: true },
    });
    if (!kitchen) throw new NotFoundException('Kitchen not found');
    if (kitchen.ownerId !== viewer.id && viewer.role !== 'ADMIN') {
      throw new ForbiddenException('You can only manage your own kitchen');
    }
    return kitchen;
  }

  async updateKitchen(viewer: Viewer, kitchenId: string, dto: UpdateKitchenDto) {
    const existing = await this.assertCanManage(viewer, kitchenId);

    const data: Prisma.KitchenUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.area !== undefined) data.area = dto.area.trim();
    if (dto.tagline !== undefined) data.tagline = cleanOptional(dto.tagline);
    if (dto.imageUrl !== undefined) data.imageUrl = cleanImageUrl(dto.imageUrl);
    if (dto.isOpen !== undefined) {
      if (dto.isOpen && existing.status !== 'APPROVED') {
        throw new BadRequestException('Kitchen must be approved before it can open');
      }
      data.isOpen = dto.isOpen;
    }
    const profileEdited =
      dto.name !== undefined ||
      dto.area !== undefined ||
      dto.tagline !== undefined ||
      dto.imageUrl !== undefined;
    if (viewer.role !== 'ADMIN' && existing.status === 'REJECTED' && profileEdited) {
      data.status = 'PENDING';
      data.reviewNote = null;
      data.reviewedAt = null;
      data.isOpen = false;
    }
    if (Object.keys(data).length === 0) throw new BadRequestException('No changes provided');

    return this.prisma.kitchen.update({
      where: { id: kitchenId },
      data,
      select: KITCHEN_MANAGE_SELECT,
    });
  }

  /** Admin — approve or reject a kitchen; rejects pause the kitchen immediately. */
  async reviewKitchen(
    viewer: Viewer,
    kitchenId: string,
    dto: { status: 'APPROVED' | 'REJECTED'; note?: string },
  ) {
    if (viewer.role !== 'ADMIN') throw new ForbiddenException('Admin access required');
    const existing = await this.prisma.kitchen.findUnique({
      where: { id: kitchenId },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Kitchen not found');

    return this.prisma.kitchen.update({
      where: { id: kitchenId },
      data: {
        status: dto.status,
        reviewNote: cleanOptional(dto.note),
        reviewedAt: new Date(),
        ...(dto.status === 'REJECTED' ? { isOpen: false } : {}),
      },
      select: KITCHEN_MANAGE_SELECT,
    });
  }

  async createDish(viewer: Viewer, kitchenId: string, dto: CreateDishDto) {
    await this.assertCanManage(viewer, kitchenId);
    return this.prisma.dish.create({
      data: {
        kitchenId,
        name: dto.name.trim(),
        description: cleanOptional(dto.description),
        category: dto.category.trim(),
        priceCents: dto.priceCents,
        prepTimeMin: dto.prepTimeMin,
        isVeg: dto.isVeg,
        available: dto.available ?? true,
        imageUrl: cleanImageUrl(dto.imageUrl),
      },
      select: DISH_MANAGE_SELECT,
    });
  }

  async updateDish(viewer: Viewer, kitchenId: string, dishId: string, dto: UpdateDishDto) {
    await this.assertCanManage(viewer, kitchenId);
    const existing = await this.prisma.dish.findFirst({
      where: { id: dishId, kitchenId },
      select: { id: true },
    });
    if (!existing) throw new NotFoundException('Dish not found');

    const data: Prisma.DishUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name.trim();
    if (dto.description !== undefined) data.description = cleanOptional(dto.description);
    if (dto.category !== undefined) data.category = dto.category.trim();
    if (dto.priceCents !== undefined) data.priceCents = dto.priceCents;
    if (dto.prepTimeMin !== undefined) data.prepTimeMin = dto.prepTimeMin;
    if (dto.isVeg !== undefined) data.isVeg = dto.isVeg;
    if (dto.available !== undefined) data.available = dto.available;
    if (dto.imageUrl !== undefined) data.imageUrl = cleanImageUrl(dto.imageUrl);
    if (Object.keys(data).length === 0) throw new BadRequestException('No changes provided');

    return this.prisma.dish.update({
      where: { id: existing.id },
      data,
      select: DISH_MANAGE_SELECT,
    });
  }

  /** Deletes a dish; returns its previous image URL so the controller can clean up the file. */
  async removeDish(viewer: Viewer, kitchenId: string, dishId: string) {
    await this.assertCanManage(viewer, kitchenId);
    const existing = await this.prisma.dish.findFirst({
      where: { id: dishId, kitchenId },
      select: { id: true, imageUrl: true },
    });
    if (!existing) throw new NotFoundException('Dish not found');
    await this.prisma.dish.delete({ where: { id: existing.id } });
    return { imageUrl: existing.imageUrl };
  }
}
