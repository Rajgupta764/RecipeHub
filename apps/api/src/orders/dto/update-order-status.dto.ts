import { IsIn } from 'class-validator';
import { ORDER_STATUSES, type OrderStatus } from '../order-state.js';

/** P9 — move an order to a new status (validated against the state machine). */
export class UpdateOrderStatusDto {
  @IsIn(ORDER_STATUSES)
  status!: OrderStatus;
}
