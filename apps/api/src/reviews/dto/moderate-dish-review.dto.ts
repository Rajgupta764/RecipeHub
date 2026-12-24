import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** PATCH /admin/dish-reviews/:id — hide an abusive review or restore a hidden one. */
export class ModerateDishReviewDto {
  @IsBoolean()
  hidden!: boolean;

  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}
