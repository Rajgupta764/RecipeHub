import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const MAX_PRICE_PAISE = 10_000_000; // ₹1,00,000

/** Admin / kitchen owner creates a dish on their menu. */
export class CreateDishDto {
  @Transform(trim)
  @IsString()
  @Length(2, 80)
  name!: string;

  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(300)
  description?: string;

  @Transform(trim)
  @IsString()
  @Length(2, 40)
  category!: string;

  @IsInt()
  @Min(100)
  @Max(MAX_PRICE_PAISE)
  priceCents!: number;

  @IsInt()
  @Min(1)
  @Max(240)
  prepTimeMin!: number;

  @IsBoolean()
  isVeg!: boolean;

  @IsOptional()
  @IsBoolean()
  available?: boolean;

  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(500)
  imageUrl?: string;
}
