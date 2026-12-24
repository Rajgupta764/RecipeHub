import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

/**
 * Structured Indian delivery address shared by the address book and checkout.
 * Every field is trimmed before validation runs so "   " fails Length.
 */
export class DeliveryAddressFieldsDto {
  @Transform(trim)
  @IsString()
  @Length(2, 80, { message: 'fullName must be between 2 and 80 characters' })
  fullName!: string;

  @Transform(trim)
  @IsString()
  @Matches(/^[6-9][0-9]{9}$/, {
    message: 'phone must be a valid 10-digit Indian mobile number',
  })
  phone!: string;

  @Transform(trim)
  @IsString()
  @Matches(/^[1-9][0-9]{5}$/, {
    message: 'pincode must be a valid 6-digit Indian PIN code',
  })
  pincode!: string;

  @Transform(trim)
  @IsString()
  @Length(3, 150, { message: 'line1 (house / flat / building) must be 3-150 characters' })
  line1!: string;

  @Transform(trim)
  @IsString()
  @Length(3, 200, { message: 'line2 (street / area) must be 3-200 characters' })
  line2!: string;

  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  landmark?: string;

  @Transform(trim)
  @IsString()
  @Length(2, 80, { message: 'city must be between 2 and 80 characters' })
  city!: string;

  @Transform(trim)
  @IsString()
  @Length(2, 80, { message: 'state must be between 2 and 80 characters' })
  state!: string;
}

/** Optional variant used by PATCH /addresses/:id. */
export class UpdateAddressFieldsDto {
  @Transform(trim)
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Length(2, 80, { message: 'fullName must be between 2 and 80 characters' })
  fullName?: string;

  @Transform(trim)
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Matches(/^[6-9][0-9]{9}$/, {
    message: 'phone must be a valid 10-digit Indian mobile number',
  })
  phone?: string;

  @Transform(trim)
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Matches(/^[1-9][0-9]{5}$/, {
    message: 'pincode must be a valid 6-digit Indian PIN code',
  })
  pincode?: string;

  @Transform(trim)
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Length(3, 150, { message: 'line1 (house / flat / building) must be 3-150 characters' })
  line1?: string;

  @Transform(trim)
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Length(3, 200, { message: 'line2 (street / area) must be 3-200 characters' })
  line2?: string;

  @Transform(trim)
  @ValidateIf((_, value) => value !== undefined && value !== null)
  @IsString()
  @MaxLength(100)
  landmark?: string;

  @Transform(trim)
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Length(2, 80, { message: 'city must be between 2 and 80 characters' })
  city?: string;

  @Transform(trim)
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Length(2, 80, { message: 'state must be between 2 and 80 characters' })
  state?: string;

  @Transform(trim)
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @Length(1, 30)
  label?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  isDefault?: boolean;
}
