import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@nestjs/authentication';
import type { User } from '../auth/auth-types.js';
import { OrdersService } from './orders.service.js';

/** P9 — owner dashboard feed: orders across every kitchen the user owns. */
@ApiTags('kitchen')
@ApiBearerAuth()
@Controller('kitchen')
export class KitchenOrdersController {
  constructor(private readonly orders: OrdersService) {}

  /** Incoming orders for my kitchens, newest first. */
  @Get('orders')
  list(@CurrentUser() user: User) {
    return this.orders.listForOwner(user.id);
  }
}
