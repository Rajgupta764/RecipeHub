import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches, Max, Min } from 'class-validator';

export const MEAL_SLOTS = ['BREAKFAST', 'LUNCH', 'DINNER'] as const;
export type MealSlot = (typeof MEAL_SLOTS)[number];

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** E1 — `?weekStart=` (any day of that week normalizes to Monday in the service). */
export class WeekQueryDto {
  @IsOptional()
  @IsString()
  @Matches(DATE_ONLY, { message: 'weekStart must be YYYY-MM-DD' })
  weekStart?: string;
}

/** E1 — explicit `POST /meal-plans`. */
export class CreatePlanDto {
  @IsString()
  @Matches(DATE_ONLY, { message: 'weekStart must be YYYY-MM-DD' })
  weekStart!: string;
}

/** E2 — upsert one (date, slot) cell. */
export class UpsertEntryDto {
  @IsString()
  @Matches(DATE_ONLY, { message: 'date must be YYYY-MM-DD' })
  date!: string;

  @IsIn(MEAL_SLOTS)
  slot!: MealSlot;

  @IsString()
  recipeId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  servings!: number;
}

/** E3 — mark an entry completed / not completed. */
export class CompleteEntryDto {
  @IsString()
  @Matches(DATE_ONLY, { message: 'date must be YYYY-MM-DD' })
  date!: string;

  @IsIn(MEAL_SLOTS)
  slot!: MealSlot;

  @IsBoolean()
  completed!: boolean;
}

/** E3 — `DELETE .../entries?date=&slot=`. */
export class EntryQueryDto {
  @IsString()
  @Matches(DATE_ONLY, { message: 'date must be YYYY-MM-DD' })
  date!: string;

  @IsIn(MEAL_SLOTS)
  slot!: MealSlot;
}
