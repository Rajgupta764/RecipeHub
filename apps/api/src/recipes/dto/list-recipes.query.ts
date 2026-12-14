import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional } from 'class-validator';

/** Invalid page/limit values are clamped in the service (FEATURES B4), not rejected. */
export class ListRecipesQueryDto {
  @IsOptional()
  @Type(() => Number)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  limit?: number;

  @IsOptional()
  @IsIn(['newest', 'popular', 'rating'])
  sort?: 'newest' | 'popular' | 'rating';

  /** `GET /users/me/recipes?includePrivate=true` — owner-only extra (FEATURES B7). */
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  includePrivate?: boolean;
}
