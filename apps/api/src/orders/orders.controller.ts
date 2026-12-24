import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '@nestjs/authentication';
import type { User } from '../auth/auth-types.js';
import { CreateOrderDto } from './dto/create-order.dto.js';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto.js';
import { OrdersService } from './orders.service.js';

/** P9 — COD orders: place, list mine, detail, status transitions (FR-9). */
@ApiTags('orders')
@ApiBearerAuth()
@Controller('orders')
export class OrdersController {
  constructor(private readonly orders: OrdersService) {}

  /** Place a COD order at one kitchen. */
  @Post()
  create(@CurrentUser() user: User, @Body() body: CreateOrderDto) {
    return this.orders.create(user.id, body);
  }

  /** My orders, newest first. */
  @Get()
  mine(@CurrentUser() user: User) {
    return this.orders.listMine(user.id);
  }

  /** Order detail — customer, owning kitchen, or platform admin. */
  @Get(':id')
  getOne(@CurrentUser() user: User, @Param('id') id: string) {
    return this.orders.getOne(user, id);
  }

  /** Advance / cancel — kitchen owner or admin, or customer cancel from PLACED. */
  @Patch(':id/status')
  updateStatus(
    @CurrentUser() user: User,
    @Param('id') id: string,
    @Body() body: UpdateOrderStatusDto,
  ) {
    return this.orders.updateStatus(user, id, body.status);
  }
}
