import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { formatDateOnly, normalizeWeekStart } from '../common/week.js';
import { aggregateIngredients, scaleQuantity, type ScaledIngredient } from './unit-merge.js';
import type { AddItemDto } from './dto/grocery.dto.js';

export interface ItemView {
  id: string;
  ingredientId: string | null;
  name: string;
  quantity: number | null;
  unit: string | null;
  source: string;
  checked: boolean;
  position: number;
  category: string | null;
  origins: { title: string; slug: string }[];
}

/** F1–F3 — grocery generation from a plan, check-off, manual items (FR-6.1–6.7). */
@Injectable()
export class GroceryService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * F1 — scale entries → aggregate (F2) → replace GENERATED items in a
   * transaction; MANUAL items survive regeneration (FR-6.6).
   */
  async fromPlan(userId: string, mealPlanId: string) {
    const plan = await this.prisma.mealPlan.findUnique({ where: { id: mealPlanId } });
    if (!plan) throw new NotFoundException('Meal plan not found');
    if (plan.userId !== userId) throw new ForbiddenException('Not your meal plan');

    const entries = await this.prisma.mealEntry.findMany({
      where: { mealPlanId: plan.id },
      include: {
        recipe: {
          select: {
            title: true,
            slug: true,
            servings: true,
            ingredients: {
              select: {
                ingredientId: true,
                nameOverride: true,
                quantity: true,
                unit: true,
                ingredient: { select: { name: true } },
              },
            },
          },
        },
      },
    });

    const scaled: ScaledIngredient[] = [];
    for (const entry of entries) {
      for (const row of entry.recipe.ingredients) {
        scaled.push({
          ingredientId: row.ingredientId,
          name: row.nameOverride ?? row.ingredient.name,
          quantity: scaleQuantity(Number(row.quantity), entry.servings, entry.recipe.servings),
          unit: row.unit,
        });
      }
    }
    const lines = aggregateIngredients(scaled);

    const list = await this.prisma.groceryList.upsert({
      where: { userId_weekStart: { userId, weekStart: plan.weekStart } },
      create: { userId, weekStart: plan.weekStart, mealPlanId: plan.id },
      update: { mealPlanId: plan.id },
    });

    await this.prisma.$transaction(async (tx) => {
      await tx.groceryItem.deleteMany({
        where: { groceryListId: list.id, source: 'GENERATED' },
      });
      if (lines.length > 0) {
        await tx.groceryItem.createMany({
          data: lines.map((line, index) => ({
            groceryListId: list.id,
            ingredientId: line.ingredientId,
            name: line.name.slice(0, 60),
            quantity: line.quantity,
            unit: (line.unit ?? '').slice(0, 20) || null,
            source: 'GENERATED' as const,
            position: index,
          })),
        });
      }
    });

    return this.listView(list.id);
  }

  /** F3 — the week's list (404 until generated). */
  async getForWeek(userId: string, weekStartInput: string) {
    const weekStart = normalizeWeekStart(weekStartInput);
    const list = await this.prisma.groceryList.findUnique({
      where: { userId_weekStart: { userId, weekStart } },
    });
    if (!list) throw new NotFoundException('No grocery list for that week yet');
    return this.listView(list.id);
  }

  /** F3 — persisted check-off. */
  async checkItem(userId: string, itemId: string, checked: boolean) {
    const item = await this.requireOwnItem(userId, itemId);
    const updated = await this.prisma.groceryItem.update({
      where: { id: item.id },
      data: { checked },
    });
    return { id: updated.id, checked: updated.checked };
  }

  /** F3 — manual add (source MANUAL → survives regeneration). */
  async addItem(userId: string, listId: string, dto: AddItemDto): Promise<{ item: ItemView }> {
    await this.requireOwnList(userId, listId);
    const last = await this.prisma.groceryItem.findFirst({
      where: { groceryListId: listId },
      orderBy: { position: 'desc' },
      select: { position: true },
    });
    const item = await this.prisma.groceryItem.create({
      data: {
        groceryListId: listId,
        name: dto.name,
        quantity: dto.quantity ?? null,
        unit: dto.unit ?? null,
        source: 'MANUAL',
        position: (last?.position ?? -1) + 1,
      },
    });
    return {
      item: {
        id: item.id,
        ingredientId: null,
        name: item.name,
        quantity: item.quantity === null ? null : Number(item.quantity),
        unit: item.unit,
        source: item.source,
        checked: item.checked,
        position: item.position,
        category: null,
        origins: [],
      },
    };
  }

  /** F3 — remove any item on your own list. */
  async removeItem(userId: string, itemId: string): Promise<void> {
    const item = await this.requireOwnItem(userId, itemId);
    await this.prisma.groceryItem.delete({ where: { id: item.id } });
  }

  private async listView(listId: string) {
    const list = await this.prisma.groceryList.findUniqueOrThrow({
      where: { id: listId },
      include: {
        items: {
          orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
          include: { ingredient: { select: { category: true } } },
        },
        mealPlan: { select: { id: true } },
      },
    });
    const origins = await this.originMap(list.mealPlanId);
    return {
      id: list.id,
      weekStart: formatDateOnly(list.weekStart),
      mealPlanId: list.mealPlanId,
      items: list.items.map((item): ItemView => ({
        id: item.id,
        ingredientId: item.ingredientId,
        name: item.name,
        quantity: item.quantity === null ? null : Number(item.quantity),
        unit: item.unit,
        source: item.source,
        checked: item.checked,
        position: item.position,
        category: item.ingredient?.category ?? null,
        origins: item.ingredientId ? (origins.get(item.ingredientId) ?? []) : [],
      })),
    };
  }

  /** FR-6.3 — which planned recipes contributed each ingredient. */
  private async originMap(mealPlanId: string | null) {
    const map = new Map<string, { title: string; slug: string }[]>();
    if (!mealPlanId) return map;
    const entries = await this.prisma.mealEntry.findMany({
      where: { mealPlanId },
      select: {
        recipe: {
          select: {
            title: true,
            slug: true,
            ingredients: { select: { ingredientId: true } },
          },
        },
      },
    });
    for (const entry of entries) {
      for (const row of entry.recipe.ingredients) {
        const list = map.get(row.ingredientId) ?? [];
        if (!list.some((recipe) => recipe.slug === entry.recipe.slug)) {
          list.push({ title: entry.recipe.title, slug: entry.recipe.slug });
        }
        map.set(row.ingredientId, list);
      }
    }
    return map;
  }

  private async requireOwnList(userId: string, listId: string) {
    const list = await this.prisma.groceryList.findUnique({ where: { id: listId } });
    if (!list) throw new NotFoundException('Grocery list not found');
    if (list.userId !== userId) throw new ForbiddenException('Not your grocery list');
    return list;
  }

  private async requireOwnItem(userId: string, itemId: string) {
    const item = await this.prisma.groceryItem.findUnique({
      where: { id: itemId },
      include: { groceryList: { select: { userId: true } } },
    });
    if (!item) throw new NotFoundException('Grocery item not found');
    if (item.groceryList.userId !== userId) throw new ForbiddenException('Not your grocery list');
    return item;
  }
}
