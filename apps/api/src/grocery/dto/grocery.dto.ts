import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** F1 — POST /grocery-lists/from-plan. */
export class FromPlanDto {
  @IsString()
  @IsNotEmpty()
  mealPlanId!: string;
}

/** F3 — GET /grocery-lists?weekStart=. */
export class GroceryWeekQueryDto {
  @IsString()
  @Matches(DATE_ONLY, { message: 'weekStart must be YYYY-MM-DD' })
  weekStart!: string;
}

/** F3 — PATCH /grocery-items/:id. */
export class CheckItemDto {
  @IsBoolean()
  checked!: boolean;
}

/** F3 — POST /grocery-lists/:id/items (manual item). */
export class AddItemDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  name!: string;

  @IsOptional()
  @Type(() => Number)
  @Min(0.01)
  @Max(99_999_999)
  quantity?: number;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  unit?: string;
}
