import { Transform } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** POST /orders/:orderId/reviews — verified purchase review for one dish. */
export class CreateDishReviewDto {
  @IsString()
  @IsNotEmpty()
  dishId!: string;

  @IsInt()
  @Min(1)
  @Max(5)
  stars!: number;

  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(500)
  comment?: string;
}
