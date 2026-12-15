import { Transform, Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class SearchFiltersDto {
  /** prep + cook minutes upper bound (FEATURES C3). */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maxTotalTime?: number;

  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  veg?: boolean;

  /** Cuisine id or slug. */
  @IsOptional()
  @IsString()
  @MaxLength(60)
  cuisine?: string;

  /** Category id or slug. */
  @IsOptional()
  @IsString()
  @MaxLength(60)
  category?: string;
}

/** POST /search/ingredients body (FEATURES C1). */
export class SearchIngredientsDto {
  /** Catalog ids or raw names/aliases — resolved server-side (exact → alias → trigram). */
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  @MaxLength(60, { each: true })
  ingredients: string[];

  @IsOptional()
  @ValidateNested()
  @Type(() => SearchFiltersDto)
  filters?: SearchFiltersDto;

  @IsOptional()
  @IsIn(['match', 'time', 'rating'])
  sort?: 'match' | 'time' | 'rating';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number;

  /** Include zero-match recipes (off by default, FEATURES C1). */
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  allowZero?: boolean;
}
