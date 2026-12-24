import { Transform } from 'class-transformer';
import { IsString, MaxLength, MinLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** PATCH /reviews/:reviewId/reply — kitchen owner's public response. */
export class ReplyDishReviewDto {
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  reply!: string;
}
