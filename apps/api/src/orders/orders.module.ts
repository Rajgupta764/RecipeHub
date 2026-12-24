import { Module } from '@nestjs/common';
import { KitchenOrdersController } from './kitchen-orders.controller.js';
import { OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';

/** Phase 9 — cloud kitchen orders + status machine (leader feedback). */
@Module({
  controllers: [OrdersController, KitchenOrdersController],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}
