import { Transform } from 'class-transformer';
import { IsOptional, IsString, Length, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** Any signed-in user opens their own cloud kitchen. */
export class CreateKitchenDto {
  @Transform(trim)
  @IsString()
  @Length(2, 80)
  name!: string;

  @Transform(trim)
  @IsString()
  @Length(2, 60)
  area!: string;

  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(200)
  tagline?: string;

  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(500)
  imageUrl?: string;
}
