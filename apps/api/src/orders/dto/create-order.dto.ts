import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { DeliveryAddressFieldsDto } from '../../addresses/dto/delivery-address.dto.js';

/** One cart line: a dish from the target kitchen and how many. */
export class OrderItemDto {
  @IsString()
  @IsNotEmpty()
  dishId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  quantity!: number;
}

/** P9 — place a COD order with a structured delivery address. */
export class CreateOrderDto extends DeliveryAddressFieldsDto {
  @IsString()
  @IsNotEmpty()
  kitchenId!: string;

  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => OrderItemDto)
  items!: OrderItemDto[];

  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;

  /** Also store this address in the user's address book. */
  @IsOptional()
  @IsBoolean()
  saveAddress?: boolean;

  /** Cash on delivery (default) or Razorpay online payment (UPI/cards). */
  @IsOptional()
  @IsIn(['COD', 'ONLINE'])
  paymentMethod?: 'COD' | 'ONLINE';
}
