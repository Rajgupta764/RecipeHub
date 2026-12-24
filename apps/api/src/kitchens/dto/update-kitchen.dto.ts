import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsString,
  Length,
  MaxLength,
  ValidateIf,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/** Owner / admin edits the kitchen profile or toggles it open / closed. */
export class UpdateKitchenDto {
  @Transform(trim)
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Length(2, 80)
  name?: string;

  @Transform(trim)
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Length(2, 60)
  area?: string;

  @Transform(trim)
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsString()
  @MaxLength(200)
  tagline?: string | null;

  @Transform(trim)
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsString()
  @MaxLength(500)
  imageUrl?: string | null;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  isOpen?: boolean;
}
