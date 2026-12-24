import { Injectable, Logger } from '@nestjs/common';
import { MailService } from '../mail/mail.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { OrderActor, OrderStatus } from './order-state.js';

@Injectable()
export class OrderNotificationsService {
  private readonly logger = new Logger(OrderNotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  notifyOrderPlaced(orderId: string): void {
    void this.sendOrderPlaced(orderId).catch((error) => {
      this.logger.warn(`Order placed notification failed: ${String(error)}`);
    });
  }

  notifyStatusChanged(orderId: string, status: OrderStatus, actor: OrderActor): void {
    void this.sendStatusChanged(orderId, status, actor).catch((error) => {
      this.logger.warn(`Order status notification failed: ${String(error)}`);
    });
  }

  private async sendOrderPlaced(orderId: string): Promise<void> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        totalCents: true,
        paymentMethod: true,
        address: true,
        phone: true,
        note: true,
        items: { select: { name: true, quantity: true, priceCents: true } },
        user: { select: { name: true, email: true } },
        kitchen: {
          select: {
            name: true,
            owner: { select: { email: true } },
          },
        },
      },
    });
    if (!order) return;

    await Promise.all([
      this.mail.sendOrderPlaced(order.user.email, {
        id: order.id,
        kitchenName: order.kitchen.name,
        items: order.items,
        totalCents: order.totalCents,
        paymentMethod: order.paymentMethod,
      }),
      this.mail.sendNewOrderToKitchen(order.kitchen.owner.email, {
        id: order.id,
        customerName: order.user.name,
        kitchenName: order.kitchen.name,
        items: order.items,
        totalCents: order.totalCents,
        paymentMethod: order.paymentMethod,
        address: order.address,
        phone: order.phone,
        note: order.note,
      }),
    ]);
  }

  private async sendStatusChanged(
    orderId: string,
    status: OrderStatus,
    actor: OrderActor,
  ): Promise<void> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        user: { select: { name: true, email: true } },
        kitchen: {
          select: {
            name: true,
            owner: { select: { email: true } },
          },
        },
      },
    });
    if (!order) return;

    const tasks: Promise<boolean>[] = [
      this.mail.sendOrderStatus(order.user.email, {
        id: order.id,
        kitchenName: order.kitchen.name,
        status,
      }),
    ];
    if (actor === 'CUSTOMER' && status === 'CANCELLED') {
      tasks.push(
        this.mail.sendOrderCancelledToKitchen(order.kitchen.owner.email, {
          id: order.id,
          customerName: order.user.name,
          kitchenName: order.kitchen.name,
        }),
      );
    }
    await Promise.all(tasks);
  }
}
