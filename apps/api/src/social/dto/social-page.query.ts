import { Type } from 'class-transformer';
import { IsOptional } from 'class-validator';

/** Page/limit are clamped in the service (FEATURES B4), not rejected. */
export class SocialPageQueryDto {
  @IsOptional()
  @Type(() => Number)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  limit?: number;
}
