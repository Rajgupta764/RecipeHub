import { Visibility } from '../../generated/prisma/client.js';
import {
  ArrayNotEmpty,
  IsBoolean,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

const UNITS = ['g', 'kg', 'ml', 'l', 'tsp', 'tbsp', 'cup', 'piece', 'pinch', 'to-taste'] as const;

export class IngredientInputDto {
  /** Catalog link; omit to create/lookup by `name`. */
  @IsOptional()
  @IsString()
  ingredientId?: string;

  /** Free-text name (required when `ingredientId` is absent). */
  @IsOptional()
  @IsString()
  @Length(1, 60)
  name?: string;

  @IsNumber()
  @Min(0.01)
  quantity!: number;

  @IsIn(UNITS)
  unit!: string;

  @IsOptional()
  @IsBoolean()
  isOptional?: boolean;
}

export class InstructionInputDto {
  @IsString()
  @Length(1, 2000)
  text!: string;

  @IsOptional()
  @IsString()
  @Length(1, 500)
  image?: string;
}

export class CreateRecipeDto {
  @IsString()
  @Length(3, 120)
  title!: string;

  @IsString()
  @Length(1, 2000)
  description!: string;

  @IsNumber()
  @Min(0)
  @Max(1440)
  prepTimeMin!: number;

  @IsNumber()
  @Min(0)
  @Max(1440)
  cookTimeMin!: number;

  @IsNumber()
  @Min(1)
  @Max(50)
  servings!: number;

  @IsString()
  @IsNotEmpty()
  categoryId!: string;

  @IsString()
  @IsNotEmpty()
  cuisineId!: string;

  @IsOptional()
  @IsEnum(Visibility)
  visibility?: Visibility;

  @IsOptional()
  @IsBoolean()
  isVeg?: boolean;

  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => IngredientInputDto)
  ingredients!: IngredientInputDto[];

  @ArrayNotEmpty()
  @ValidateNested({ each: true })
  @Type(() => InstructionInputDto)
  instructions!: InstructionInputDto[];
}
