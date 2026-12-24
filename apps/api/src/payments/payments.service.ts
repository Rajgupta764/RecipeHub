import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { User } from '../auth/auth-types.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { VerifyPaymentDto } from './dto/verify-payment.dto.js';

interface RazorpayOrderResponse {
  id?: string;
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(private readonly prisma: PrismaService) {}

  private keyId(): string | null {
    return process.env.RAZORPAY_KEY_ID?.trim() || null;
  }

  private keySecret(): string | null {
    return process.env.RAZORPAY_KEY_SECRET?.trim() || null;
  }

  config() {
    const enabled = Boolean(this.keyId() && this.keySecret());
    return {
      enabled,
      provider: enabled ? 'razorpay' : 'none',
      keyId: enabled ? this.keyId() : null,
    };
  }

  async initiate(user: Pick<User, 'id'>, orderId: string) {
    const keyId = this.keyId();
    const keySecret = this.keySecret();
    if (!keyId || !keySecret) {
      throw new ServiceUnavailableException('Online payments are not configured');
    }

    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        userId: true,
        status: true,
        paymentMethod: true,
        paymentStatus: true,
        razorpayOrderId: true,
        totalCents: true,
        kitchen: { select: { name: true } },
      },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.userId !== user.id) {
      throw new ForbiddenException('Only the customer can pay for this order');
    }
    if (order.paymentMethod !== 'ONLINE') {
      throw new BadRequestException('This order is cash on delivery');
    }
    if (order.paymentStatus === 'PAID') {
      throw new BadRequestException('This order is already paid');
    }
    if (order.status === 'CANCELLED') {
      throw new BadRequestException('Cancelled orders cannot be paid');
    }

    let razorpayOrderId = order.razorpayOrderId;
    if (!razorpayOrderId) {
      let response: Response;
      try {
        response = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: order.totalCents,
            currency: 'INR',
            receipt: order.id.slice(0, 40),
            notes: { orderId: order.id },
          }),
          signal: AbortSignal.timeout(10_000),
        });
      } catch (error) {
        this.logger.error(`Razorpay order request failed: ${String(error)}`);
        throw new ServiceUnavailableException('Payment provider is unavailable');
      }
      if (!response.ok) {
        const detail = await response.text().catch(() => '');
        this.logger.error(`Razorpay rejected order (${response.status}): ${detail}`);
        throw new ServiceUnavailableException('Payment provider is unavailable');
      }
      const data = (await response.json()) as RazorpayOrderResponse;
      if (!data.id) throw new ServiceUnavailableException('Payment provider is unavailable');
      razorpayOrderId = data.id;
      await this.prisma.order.update({
        where: { id: order.id },
        data: { razorpayOrderId },
      });
    }

    return {
      orderId: order.id,
      keyId,
      razorpayOrderId,
      amount: order.totalCents,
      currency: 'INR',
      kitchenName: order.kitchen.name,
    };
  }

  async verify(user: Pick<User, 'id'>, orderId: string, dto: VerifyPaymentDto) {
    const keySecret = this.keySecret();
    if (!keySecret) {
      throw new ServiceUnavailableException('Online payments are not configured');
    }

    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        userId: true,
        paymentMethod: true,
        paymentStatus: true,
        razorpayOrderId: true,
      },
    });
    if (!order) throw new NotFoundException('Order not found');
    if (order.userId !== user.id) {
      throw new ForbiddenException('Only the customer can verify this payment');
    }
    if (order.paymentMethod !== 'ONLINE') {
      throw new BadRequestException('This order is cash on delivery');
    }
    if (order.paymentStatus === 'PAID') {
      return { paid: true, orderId: order.id, paymentStatus: 'PAID' as const };
    }
    if (!order.razorpayOrderId || order.razorpayOrderId !== dto.razorpayOrderId) {
      throw new BadRequestException('Payment does not match this order');
    }

    const expected = createHmac('sha256', keySecret)
      .update(`${dto.razorpayOrderId}|${dto.razorpayPaymentId}`)
      .digest('hex');
    if (!safeEqual(expected, dto.razorpaySignature)) {
      throw new BadRequestException('Payment verification failed');
    }

    await this.prisma.order.updateMany({
      where: { id: order.id, paymentStatus: { not: 'PAID' } },
      data: {
        paymentStatus: 'PAID',
        razorpayPaymentId: dto.razorpayPaymentId,
        paidAt: new Date(),
      },
    });
    return { paid: true, orderId: order.id, paymentStatus: 'PAID' as const };
  }

  async webhook(signature: string | undefined, rawBody: Buffer | undefined) {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
    if (!secret) {
      throw new ServiceUnavailableException('Payment webhook is not configured');
    }
    if (!signature || !rawBody) {
      throw new BadRequestException('Missing webhook signature');
    }
    const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
    if (!safeEqual(expected, signature)) {
      throw new BadRequestException('Invalid webhook signature');
    }

    let event: {
      event?: string;
      payload?: { payment?: { entity?: { id?: string; order_id?: string; amount?: number } } };
    };
    try {
      event = JSON.parse(rawBody.toString('utf8'));
    } catch {
      throw new BadRequestException('Invalid webhook payload');
    }
    if (event.event !== 'payment.captured') return { received: true };
    const entity = event.payload?.payment?.entity;
    if (!entity?.id || !entity.order_id) return { received: true };

    const order = await this.prisma.order.findUnique({
      where: { razorpayOrderId: entity.order_id },
      select: { id: true, totalCents: true },
    });
    if (!order || entity.amount !== order.totalCents) return { received: true };

    await this.prisma.order.updateMany({
      where: { id: order.id, paymentStatus: { not: 'PAID' } },
      data: {
        paymentStatus: 'PAID',
        razorpayPaymentId: entity.id,
        paidAt: new Date(),
      },
    });
    return { received: true };
  }
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
