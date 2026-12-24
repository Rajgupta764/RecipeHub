import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import type { User } from '../auth/auth-types.js';
import { MAX_SAVED_ADDRESSES } from '../addresses/addresses.service.js';
import { cleanOptional, formatAddressText } from '../addresses/address-format.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { OrderNotificationsService } from './order-notifications.service.js';
import { PaymentsService } from '../payments/payments.service.js';
import {
  canTransition,
  isReachableTransition,
  nextStatuses,
  type OrderActor,
  type OrderStatus,
} from './order-state.js';
import type { CreateOrderDto } from './dto/create-order.dto.js';

/** Flat delivery fee on every marketplace order (₹25), in paise. */
export const DELIVERY_FEE_CENTS = 2500;
const MAX_LINES = 20;
const MAX_PER_DISH = 20;
const MAX_ADDRESS_SNAPSHOT = 300;

const ORDER_INCLUDE = {
  kitchen: {
    select: {
      id: true,
      slug: true,
      name: true,
      area: true,
      ownerId: true,
      owner: { select: { username: true } },
    },
  },
  user: { select: { username: true, name: true } },
  items: {
    select: { id: true, dishId: true, name: true, priceCents: true, quantity: true },
    orderBy: { name: 'asc' },
  },
  history: {
    orderBy: { createdAt: 'asc' },
    select: { status: true, createdAt: true },
  },
  reviews: {
    orderBy: { createdAt: 'desc' },
    select: { id: true, dishId: true, stars: true, comment: true, status: true, createdAt: true },
  },
} satisfies Prisma.OrderInclude;

type OrderWithRelations = Prisma.OrderGetPayload<{ include: typeof ORDER_INCLUDE }>;

function toView(order: OrderWithRelations, actor: OrderActor) {
  return {
    id: order.id,
    status: order.status,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    paidAt: order.paidAt,
    address: order.address,
    deliveryAddress: {
      fullName: order.recipientName ?? order.user.name,
      phone: order.phone,
      pincode: order.pincode,
      line1: order.line1 ?? order.address,
      line2: order.line2 ?? '',
      landmark: order.landmark,
      city: order.city,
      state: order.state,
    },
    note: order.note,
    subtotalCents: order.subtotalCents,
    deliveryFeeCents: order.deliveryFeeCents,
    totalCents: order.totalCents,
    placedAt: order.placedAt,
    updatedAt: order.updatedAt,
    kitchen: {
      id: order.kitchen.id,
      slug: order.kitchen.slug,
      name: order.kitchen.name,
      area: order.kitchen.area,
      ownerUsername: order.kitchen.owner.username,
    },
    customer: order.user,
    items: order.items,
    history: order.history.map((event) => ({ status: event.status, at: event.createdAt })),
    reviews: order.reviews,
    /** What this viewer may do next — drives the tracking page + dashboard buttons. */
    nextStatuses: nextStatuses(order.status as OrderStatus, actor),
  };
}

function actorFor(
  viewer: Pick<User, 'id' | 'role'>,
  order: { userId: string; kitchen: { ownerId: string } },
): OrderActor | null {
  if (viewer.role === 'ADMIN') return 'ADMIN';
  if (order.kitchen.ownerId === viewer.id) return 'OWNER';
  if (order.userId === viewer.id) return 'CUSTOMER';
  return null;
}

/** P9 — COD orders: server-side pricing, order-state transitions, ownership. */
@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: OrderNotificationsService,
    private readonly payments: PaymentsService,
  ) {}

  /** Place an order: validate kitchen + dishes, snapshot delivery address and prices. */
  async create(userId: string, dto: CreateOrderDto) {
    const paymentMethod = dto.paymentMethod ?? 'COD';
    if (paymentMethod === 'ONLINE' && !this.payments.config().enabled) {
      throw new BadRequestException('Online payment is not available right now; choose cash on delivery');
    }
    const kitchen = await this.prisma.kitchen.findUnique({
      where: { id: dto.kitchenId },
      select: { id: true, isOpen: true, status: true },
    });
    if (!kitchen) throw new NotFoundException('Kitchen not found');
    if (kitchen.status !== 'APPROVED') {
      throw new BadRequestException('This kitchen is not accepting orders yet');
    }
    if (!kitchen.isOpen) throw new BadRequestException('This kitchen is currently closed');

    const wanted = new Map<string, number>();
    for (const line of dto.items) {
      const merged = (wanted.get(line.dishId) ?? 0) + line.quantity;
      if (merged > MAX_PER_DISH) {
        throw new BadRequestException(`At most ${MAX_PER_DISH} of one dish per order`);
      }
      wanted.set(line.dishId, merged);
    }
    if (wanted.size > MAX_LINES) {
      throw new BadRequestException(`At most ${MAX_LINES} different dishes per order`);
    }

    const dishIds = [...wanted.keys()];
    const dishes = await this.prisma.dish.findMany({
      where: { id: { in: dishIds }, kitchenId: kitchen.id, available: true },
      select: { id: true, name: true, priceCents: true },
    });
    if (dishes.length !== dishIds.length) {
      throw new BadRequestException('One or more dishes are unavailable at this kitchen');
    }

    const lines = dishes.map((dish) => ({
      dishId: dish.id,
      name: dish.name,
      priceCents: dish.priceCents,
      quantity: wanted.get(dish.id) ?? 0,
    }));
    const subtotalCents = lines.reduce((n, l) => n + l.priceCents * l.quantity, 0);
    const deliveryFeeCents = DELIVERY_FEE_CENTS;

    const address = {
      recipientName: dto.fullName.trim(),
      phone: dto.phone.trim(),
      pincode: dto.pincode.trim(),
      line1: dto.line1.trim(),
      line2: dto.line2.trim(),
      landmark: cleanOptional(dto.landmark),
      city: dto.city.trim(),
      state: dto.state.trim(),
    };
    const addressSnapshot = formatAddressText(address).slice(0, MAX_ADDRESS_SNAPSHOT);

    const created = await this.prisma.order.create({
      data: {
        userId,
        kitchenId: kitchen.id,
        paymentMethod,
        paymentStatus: 'PENDING',
        address: addressSnapshot,
        recipientName: address.recipientName,
        phone: address.phone,
        pincode: address.pincode,
        line1: address.line1,
        line2: address.line2,
        landmark: address.landmark,
        city: address.city,
        state: address.state,
        note: dto.note?.trim() || null,
        subtotalCents,
        deliveryFeeCents,
        totalCents: subtotalCents + deliveryFeeCents,
        items: { create: lines },
        history: { create: { status: 'PLACED' } },
      },
      include: ORDER_INCLUDE,
    });

    if (dto.saveAddress) {
      try {
        const count = await this.prisma.address.count({ where: { userId } });
        if (count < MAX_SAVED_ADDRESSES) {
          const isDefault = count === 0;
          await this.prisma.$transaction(async (tx) => {
            if (isDefault) {
              await tx.address.updateMany({
                where: { userId, isDefault: true },
                data: { isDefault: false },
              });
            }
            await tx.address.create({
              data: {
                userId,
                label: 'Home',
                fullName: address.recipientName,
                phone: address.phone,
                pincode: address.pincode,
                line1: address.line1,
                line2: address.line2,
                landmark: address.landmark,
                city: address.city,
                state: address.state,
                isDefault,
              },
            });
          });
        }
      } catch {
        // Saving to the address book is a convenience; the order already exists.
      }
    }

    this.notifications.notifyOrderPlaced(created.id);
    return toView(created, 'CUSTOMER');
  }

  /** Customer — my orders, newest first. */
  async listMine(userId: string) {
    const orders = await this.prisma.order.findMany({
      where: { userId },
      orderBy: { placedAt: 'desc' },
      take: 50,
      include: ORDER_INCLUDE,
    });
    return orders.map((order) => toView(order, 'CUSTOMER'));
  }

  /** Kitchen owner — orders across every kitchen I own, newest first. */
  async listForOwner(ownerId: string) {
    const orders = await this.prisma.order.findMany({
      where: { kitchen: { ownerId } },
      orderBy: { placedAt: 'desc' },
      take: 100,
      include: ORDER_INCLUDE,
    });
    return orders.map((order) => toView(order, 'OWNER'));
  }

  /** Platform admin — every order, newest first. */
  async listAllForAdmin(viewer: Pick<User, 'id' | 'role'>) {
    if (viewer.role !== 'ADMIN') throw new ForbiddenException('Admin access required');
    const orders = await this.prisma.order.findMany({
      orderBy: { placedAt: 'desc' },
      take: 200,
      include: ORDER_INCLUDE,
    });
    return orders.map((order) => toView(order, 'ADMIN'));
  }

  /** Order detail — the customer, owning kitchen, or an admin may read it. */
  async getOne(viewer: Pick<User, 'id' | 'role'>, orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: ORDER_INCLUDE,
    });
    if (!order) throw new NotFoundException('Order not found');
    const actor = actorFor(viewer, order);
    if (!actor) throw new ForbiddenException('You do not have access to this order');
    return toView(order, actor);
  }

  /** Move an order along the state machine (guarded against concurrent writers). */
  async updateStatus(viewer: Pick<User, 'id' | 'role'>, orderId: string, status: OrderStatus) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        userId: true,
        status: true,
        paymentMethod: true,
        paymentStatus: true,
        kitchen: { select: { ownerId: true } },
      },
    });
    if (!order) throw new NotFoundException('Order not found');
    const actor = actorFor(viewer, order);
    if (!actor) throw new ForbiddenException('You do not have access to this order');

    const from = order.status as OrderStatus;
    if (from === status) throw new BadRequestException(`Order is already ${status}`);
    if (!canTransition(from, status, actor)) {
      if (actor === 'CUSTOMER' && isReachableTransition(from, status)) {
        throw new ForbiddenException('Only the kitchen can make this change');
      }
      throw new BadRequestException(`Order cannot move from ${from} to ${status}`);
    }
    if (
      from === 'PLACED' &&
      status === 'ACCEPTED' &&
      order.paymentMethod === 'ONLINE' &&
      order.paymentStatus !== 'PAID'
    ) {
      throw new BadRequestException('Order payment is pending; wait for the customer to pay');
    }

    await this.prisma.$transaction(async (tx) => {
      const moved = await tx.order.updateMany({
        where: { id: order.id, status: from },
        data: { status },
      });
      if (moved.count === 0) {
        throw new BadRequestException('Order status just changed — refresh and try again');
      }
      await tx.orderStatusEvent.create({ data: { orderId: order.id, status } });
    });

    this.notifications.notifyStatusChanged(order.id, status, actor);
    const fresh = await this.prisma.order.findUniqueOrThrow({
      where: { id: order.id },
      include: ORDER_INCLUDE,
    });
    return toView(fresh, actor);
  }
}
