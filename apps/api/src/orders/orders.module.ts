import { Module } from '@nestjs/common';
import { PaymentsModule } from '../payments/payments.module.js';
import { KitchenOrdersController } from './kitchen-orders.controller.js';
import { OrderNotificationsService } from './order-notifications.service.js';
import { OrdersController } from './orders.controller.js';
import { OrdersService } from './orders.service.js';

/** Phase 9 — cloud kitchen orders + status machine (leader feedback). */
@Module({
  imports: [PaymentsModule],
  controllers: [OrdersController, KitchenOrdersController],
  providers: [OrdersService, OrderNotificationsService],
  exports: [OrdersService],
})
export class OrdersModule {}
