import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const MAX_PRICE_PAISE = 10_000_000; // ₹1,00,000

/** Admin / kitchen owner edits a dish; every field is optional. */
export class UpdateDishDto {
  @Transform(trim)
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Length(2, 80)
  name?: string;

  @Transform(trim)
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsString()
  @MaxLength(300)
  description?: string | null;

  @Transform(trim)
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Length(2, 40)
  category?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(100)
  @Max(MAX_PRICE_PAISE)
  priceCents?: number;

  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(1)
  @Max(240)
  prepTimeMin?: number;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  isVeg?: boolean;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  available?: boolean;

  @Transform(trim)
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsString()
  @MaxLength(500)
  imageUrl?: string | null;
}
