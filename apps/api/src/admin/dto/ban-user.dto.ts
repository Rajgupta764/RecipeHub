import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class BanUserDto {
  @IsBoolean()
  banned!: boolean;

  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}
