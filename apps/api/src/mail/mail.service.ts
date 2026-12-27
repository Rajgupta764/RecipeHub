import { Injectable, Logger } from '@nestjs/common';

interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  private appUrl(path: string): string {
    const base = (process.env.APP_URL ?? 'http://localhost:5173').replace(/\/+$/, '');
    return `${base}${path}`;
  }

  async sendEmailVerification(to: string, token: string): Promise<boolean> {
    const link = this.appUrl(`/verify-email?token=${encodeURIComponent(token)}`);
    return this.send({
      to,
      subject: 'Verify your RecipeHub email',
      text: [
        'Welcome to RecipeHub!',
        '',
        'Confirm your email address by opening this link (valid for 24 hours):',
        link,
        '',
        'If you did not create an account, you can ignore this email.',
      ].join('\n'),
    });
  }

  async sendPasswordReset(to: string, token: string): Promise<boolean> {
    const link = this.appUrl(`/reset-password?token=${encodeURIComponent(token)}`);
    return this.send({
      to,
      subject: 'Reset your RecipeHub password',
      text: [
        'We received a request to reset your RecipeHub password.',
        '',
        'Open this link to choose a new password (valid for 1 hour):',
        link,
        '',
        'If you did not request a reset, ignore this email �?" your password has not changed.',
      ].join('\n'),
    });
  }

  async sendEmailChange(to: string, token: string): Promise<boolean> {
    const link = this.appUrl(`/confirm-email-change?token=${encodeURIComponent(token)}`);
    return this.send({
      to,
      subject: 'Confirm your new RecipeHub email',
      text: [
        'We received a request to change the email address on your RecipeHub account.',
        '',
        'Open this link to confirm your new email address (valid for 1 hour):',
        link,
        '',
        'Your current email stays active until you confirm this link.',
        'If you did not request this change, ignore this email and consider changing your password.',
      ].join('\n'),
    });
  }

  async sendOrderPlaced(
    to: string,
    order: {
      id: string;
      kitchenName: string;
      items: { name: string; quantity: number; priceCents: number }[];
      totalCents: number;
      paymentMethod: string;
    },
  ): Promise<boolean> {
    const link = this.appUrl(`/orders/${order.id}`);
    return this.send({
      to,
      subject: `Order placed at ${order.kitchenName}`,
      text: [
        `Your order at ${order.kitchenName} was placed successfully.`,
        '',
        ...order.items.map((item) => `${item.quantity} x ${item.name} - ${formatMoney(item.priceCents * item.quantity)}`),
        `Total (including delivery): ${formatMoney(order.totalCents)}`,
        '',
        `Track your order: ${link}`,
        '',
        order.paymentMethod === 'ONLINE'
          ? 'Payment: online. Complete payment in the app so the kitchen can accept your order.'
          : 'Payment is cash on delivery.',
      ].join('\n'),
    });
  }

  async sendNewOrderToKitchen(
    to: string,
    order: {
      id: string;
      customerName: string;
      kitchenName: string;
      items: { name: string; quantity: number; priceCents: number }[];
      totalCents: number;
      address: string;
      phone: string | null;
      note: string | null;
      paymentMethod: string;
    },
  ): Promise<boolean> {
    const link = this.appUrl(`/orders/${order.id}`);
    return this.send({
      to,
      subject: `New order from ${order.customerName}`,
      text: [
        `You have a new order at ${order.kitchenName}.`,
        '',
        ...order.items.map((item) => `${item.quantity} x ${item.name} - ${formatMoney(item.priceCents * item.quantity)}`),
        `Total: ${formatMoney(order.totalCents)}`,
        `Payment: ${order.paymentMethod === 'ONLINE' ? 'online (pending until paid)' : 'cash on delivery'}`,
        '',
        `Customer: ${order.customerName}`,
        `Delivery address: ${order.address}`,
        `Phone: ${order.phone ?? 'not provided'}`,
        ...(order.note ? [`Note: ${order.note}`] : []),
        '',
        `Manage the order: ${link}`,
      ].join('\n'),
    });
  }

  async sendOrderStatus(
    to: string,
    order: {
      id: string;
      kitchenName: string;
      status: string;
    },
  ): Promise<boolean> {
    const message = statusMessage(order.status, order.kitchenName);
    const link = this.appUrl(`/orders/${order.id}`);
    return this.send({
      to,
      subject: `Order update: ${statusLabel(order.status)} - ${order.kitchenName}`,
      text: [
        message,
        '',
        `View your order: ${link}`,
      ].join('\n'),
    });
  }

  async sendOrderCancelledToKitchen(
    to: string,
    order: { id: string; customerName: string; kitchenName: string },
  ): Promise<boolean> {
    const link = this.appUrl(`/orders/${order.id}`);
    return this.send({
      to,
      subject: `Order cancelled by ${order.customerName}`,
      text: [
        `${order.customerName} cancelled their order at ${order.kitchenName}.`,
        '',
        `View the order: ${link}`,
      ].join('\n'),
    });
  }

  private async send(message: MailMessage): Promise<boolean> {
    const apiKey = process.env.RESEND_API_KEY?.trim();
    if (!apiKey) {
      if (process.env.NODE_ENV === 'production') {
        this.logger.warn('RESEND_API_KEY is not configured; email was not sent');
      } else if (process.env.NODE_ENV !== 'test') {
        this.logger.log(`[dev email] to=${message.to} subject="${message.subject}"\n${message.text}`);
      }
      return false;
    }
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: process.env.MAIL_FROM?.trim() || 'RecipeHub <onboarding@resend.dev>',
          to: [message.to],
          subject: message.subject,
          text: message.text,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) {
        const detail = await response.text().catch(() => '');
        this.logger.error(`Email provider rejected message (${response.status}): ${detail}`);
        return false;
      }
      return true;
    } catch (error) {
      this.logger.error(`Email send failed: ${String(error)}`);
      return false;
    }
  }
}

function formatMoney(cents: number): string {
  return `Rs. ${(cents / 100).toFixed(2)}`;
}

function statusLabel(status: string): string {
  const labels: Record<string, string> = {
    PLACED: 'placed',
    ACCEPTED: 'accepted',
    PREPARING: 'preparing',
    READY: 'ready',
    OUT_FOR_DELIVERY: 'out for delivery',
    DELIVERED: 'delivered',
    CANCELLED: 'cancelled',
  };
  return labels[status] ?? status.toLowerCase();
}

function statusMessage(status: string, kitchenName: string): string {
  switch (status) {
    case 'PLACED':
      return `We received your order at ${kitchenName}.`;
    case 'ACCEPTED':
      return `${kitchenName} accepted your order.`;
    case 'PREPARING':
      return `${kitchenName} is preparing your order.`;
    case 'READY':
      return `Your order from ${kitchenName} is ready.`;
    case 'OUT_FOR_DELIVERY':
      return `Your order from ${kitchenName} is out for delivery.`;
    case 'DELIVERED':
      return `Your order from ${kitchenName} has been delivered. Enjoy!`;
    case 'CANCELLED':
      return `Your order from ${kitchenName} was cancelled.`;
    default:
      return `Your order at ${kitchenName} is now ${statusLabel(status)}.`;
  }
}
