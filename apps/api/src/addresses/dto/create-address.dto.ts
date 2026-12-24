import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, Length } from 'class-validator';
import { DeliveryAddressFieldsDto } from './delivery-address.dto.js';

/** Address book entry created from the profile or checkout. */
export class CreateAddressDto extends DeliveryAddressFieldsDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString()
  @Length(1, 30)
  label?: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}
