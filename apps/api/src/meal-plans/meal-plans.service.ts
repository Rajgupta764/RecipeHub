import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { addDays, formatDateOnly, normalizeWeekStart, parseDateOnly } from '../common/week.js';
import type { CompleteEntryDto, EntryQueryDto, UpsertEntryDto } from './dto/meal-plans.dto.js';

const ENTRY_RECIPE_SELECT = {
  id: true,
  slug: true,
  title: true,
  coverImageUrl: true,
  servings: true,
  isVeg: true,
  kcalPerServing: true,
  proteinPerServing: true,
  category: { select: { name: true, slug: true } },
} satisfies Prisma.RecipeSelect;

export interface EntryView {
  id: string;
  date: string;
  slot: string;
  recipeId: string;
  servings: number;
  completed: boolean;
  recipe: Prisma.RecipeGetPayload<{ select: typeof ENTRY_RECIPE_SELECT }>;
}

/** E1–E4 — weekly plans: auto-create, entry upsert/replace, complete, history. */
@Injectable()
export class MealPlansService {
  constructor(private readonly prisma: PrismaService) {}

  /** E1 — get-or-create the plan for any date in the week (Monday-normalized). */
  async getOrCreateWeek(userId: string, weekStartInput: string): Promise<{
    id: string;
    weekStart: string;
    entries: EntryView[];
  }> {
    const weekStart = normalizeWeekStart(weekStartInput);
    const plan = await this.prisma.mealPlan.upsert({
      where: { userId_weekStart: { userId, weekStart } },
      create: { userId, weekStart },
      update: {},
    });
    return this.weekView(plan.id, plan.weekStart);
  }

  /** E4 — latest 12 weeks (newest first) with entry/completed counts. */
  async history(userId: string): Promise<{
    items: { id: string; weekStart: string; entryCount: number; completedCount: number }[];
  }> {
    const plans = await this.prisma.mealPlan.findMany({
      where: { userId },
      orderBy: { weekStart: 'desc' },
      take: 12,
      include: { entries: { select: { completed: true } } },
    });
    return {
      items: plans.map((plan) => ({
        id: plan.id,
        weekStart: formatDateOnly(plan.weekStart),
        entryCount: plan.entries.length,
        completedCount: plan.entries.filter((entry) => entry.completed).length,
      })),
    };
  }

  /** E2 — PUT upsert: replace the (date, slot) cell; date must be in the plan week. */
  async upsertEntry(userId: string, planId: string, dto: UpsertEntryDto): Promise<{ entry: EntryView }> {
    const plan = await this.requireOwnerPlan(userId, planId);
    const date = parseDateOnly(dto.date);
    const weekEnd = addDays(plan.weekStart, 6);
    if (date.getTime() < plan.weekStart.getTime() || date.getTime() > weekEnd.getTime()) {
      throw new BadRequestException('date must fall within the plan week');
    }

    const recipe = await this.prisma.recipe.findFirst({
      where: {
        id: dto.recipeId,
        deletedAt: null,
        OR: [{ visibility: 'PUBLIC' }, { userId }],
      },
      select: { id: true },
    });
    if (!recipe) throw new NotFoundException('Recipe not found');

    const entry = await this.prisma.mealEntry.upsert({
      where: { mealPlanId_date_slot: { mealPlanId: plan.id, date, slot: dto.slot } },
      create: {
        mealPlanId: plan.id,
        date,
        slot: dto.slot,
        recipeId: dto.recipeId,
        servings: dto.servings,
      },
      update: { recipeId: dto.recipeId, servings: dto.servings },
      include: { recipe: { select: ENTRY_RECIPE_SELECT } },
    });
    return { entry: mapEntry(entry) };
  }

  /** E3 — remove a cell (idempotent: missing entry still 204). */
  async deleteEntry(userId: string, planId: string, dto: EntryQueryDto): Promise<void> {
    const plan = await this.requireOwnerPlan(userId, planId);
    await this.prisma.mealEntry.deleteMany({
      where: { mealPlanId: plan.id, date: parseDateOnly(dto.date), slot: dto.slot },
    });
  }

  /** E3 — completed flag persists across sessions. */
  async completeEntry(
    userId: string,
    planId: string,
    dto: CompleteEntryDto,
  ): Promise<{ entry: EntryView }> {
    const plan = await this.requireOwnerPlan(userId, planId);
    try {
      const entry = await this.prisma.mealEntry.update({
        where: {
          mealPlanId_date_slot: { mealPlanId: plan.id, date: parseDateOnly(dto.date), slot: dto.slot },
        },
        data: { completed: dto.completed },
        include: { recipe: { select: ENTRY_RECIPE_SELECT } },
      });
      return { entry: mapEntry(entry) };
    } catch (error) {
      if ((error as { code?: string }).code === 'P2025') {
        throw new NotFoundException('Meal entry not found');
      }
      throw error;
    }
  }

  private async requireOwnerPlan(userId: string, planId: string) {
    const plan = await this.prisma.mealPlan.findUnique({ where: { id: planId } });
    if (!plan) throw new NotFoundException('Meal plan not found');
    if (plan.userId !== userId) throw new ForbiddenException('Not your meal plan');
    return plan;
  }

  private async weekView(planId: string, weekStart: Date) {
    const entries = await this.prisma.mealEntry.findMany({
      where: { mealPlanId: planId },
      orderBy: [{ date: 'asc' }, { slot: 'asc' }],
      include: { recipe: { select: ENTRY_RECIPE_SELECT } },
    });
    return {
      id: planId,
      weekStart: formatDateOnly(weekStart),
      entries: entries.map(mapEntry),
    };
  }
}

function mapEntry(entry: {
  id: string;
  date: Date;
  slot: string;
  recipeId: string;
  servings: number;
  completed: boolean;
  recipe: Prisma.RecipeGetPayload<{ select: typeof ENTRY_RECIPE_SELECT }>;
}): EntryView {
  return {
    id: entry.id,
    date: formatDateOnly(entry.date),
    slot: entry.slot,
    recipeId: entry.recipeId,
    servings: entry.servings,
    completed: entry.completed,
    recipe: entry.recipe,
  };
}
