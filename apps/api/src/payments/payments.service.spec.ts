import { createHmac } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { PaymentsService } from './payments.service.js';

const ENV_KEYS = ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET'] as const;

function makeService() {
  const prisma = {
    order: {
      findUnique: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
  };
  return {
    service: new PaymentsService(prisma as unknown as PrismaService),
    prisma,
  };
}

const baseOrder = {
  id: 'order-1',
  userId: 'user-1',
  status: 'PLACED',
  paymentMethod: 'ONLINE',
  paymentStatus: 'PENDING',
  razorpayOrderId: null,
  totalCents: 37200,
  kitchen: { name: 'Spice Route Kitchen' },
};

describe('PaymentsService', () => {
  const saved = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));

  afterEach(() => {
    vi.unstubAllGlobals();
    for (const key of ENV_KEYS) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  });

  it('exposes disabled config when Razorpay keys are absent', () => {
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;
    const { service } = makeService();
    expect(service.config()).toEqual({ enabled: false, provider: 'none', keyId: null });
  });

  it('creates a Razorpay order and saves its id on the order', async () => {
    process.env.RAZORPAY_KEY_ID = 'rzp_test_key';
    process.env.RAZORPAY_KEY_SECRET = 'rzp_test_secret';
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: 'order_rzp_1' }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { service, prisma } = makeService();
    prisma.order.findUnique.mockResolvedValue(baseOrder);

    const result = await service.initiate({ id: 'user-1' }, 'order-1');

    expect(result).toMatchObject({
      orderId: 'order-1',
      keyId: 'rzp_test_key',
      razorpayOrderId: 'order_rzp_1',
      amount: 37200,
      currency: 'INR',
    });
    expect(prisma.order.update).toHaveBeenCalledWith({
      where: { id: 'order-1' },
      data: { razorpayOrderId: 'order_rzp_1' },
    });
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.razorpay.com/v1/orders');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toMatchObject({
      amount: 37200,
      currency: 'INR',
      receipt: 'order-1',
    });
  });

  it('rejects online payment for cash-on-delivery orders', async () => {
    process.env.RAZORPAY_KEY_ID = 'rzp_test_key';
    process.env.RAZORPAY_KEY_SECRET = 'rzp_test_secret';
    const { service, prisma } = makeService();
    prisma.order.findUnique.mockResolvedValue({ ...baseOrder, paymentMethod: 'COD' });

    await expect(service.initiate({ id: 'user-1' }, 'order-1')).rejects.toMatchObject({
      status: 400,
    });
  });

  it('verifies a valid Razorpay signature and marks the order paid', async () => {
    process.env.RAZORPAY_KEY_ID = 'rzp_test_key';
    process.env.RAZORPAY_KEY_SECRET = 'rzp_test_secret';
    const { service, prisma } = makeService();
    prisma.order.findUnique.mockResolvedValue({ ...baseOrder, razorpayOrderId: 'order_rzp_1' });
    const signature = createHmac('sha256', 'rzp_test_secret')
      .update('order_rzp_1|pay_123')
      .digest('hex');

    const result = await service.verify({ id: 'user-1' }, 'order-1', {
      razorpayOrderId: 'order_rzp_1',
      razorpayPaymentId: 'pay_123',
      razorpaySignature: signature,
    });

    expect(result).toEqual({ paid: true, orderId: 'order-1', paymentStatus: 'PAID' });
    expect(prisma.order.updateMany).toHaveBeenCalledWith({
      where: { id: 'order-1', paymentStatus: { not: 'PAID' } },
      data: expect.objectContaining({
        paymentStatus: 'PAID',
        razorpayPaymentId: 'pay_123',
        paidAt: expect.any(Date),
      }),
    });
  });

  it('rejects an invalid payment signature', async () => {
    process.env.RAZORPAY_KEY_ID = 'rzp_test_key';
    process.env.RAZORPAY_KEY_SECRET = 'rzp_test_secret';
    const { service, prisma } = makeService();
    prisma.order.findUnique.mockResolvedValue({ ...baseOrder, razorpayOrderId: 'order_rzp_1' });

    await expect(
      service.verify({ id: 'user-1' }, 'order-1', {
        razorpayOrderId: 'order_rzp_1',
        razorpayPaymentId: 'pay_123',
        razorpaySignature: 'not-a-valid-signature',
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(prisma.order.updateMany).not.toHaveBeenCalled();
  });

  it('accepts a signed webhook and marks matching orders paid', async () => {
    process.env.RAZORPAY_WEBHOOK_SECRET = 'whsec_test';
    const { service, prisma } = makeService();
    prisma.order.findUnique.mockResolvedValue({ id: 'order-1', totalCents: 37200 });
    const payload = Buffer.from(
      JSON.stringify({
        event: 'payment.captured',
        payload: {
          payment: { entity: { id: 'pay_123', order_id: 'order_rzp_1', amount: 37200 } },
        },
      }),
    );
    const signature = createHmac('sha256', 'whsec_test').update(payload).digest('hex');

    await service.webhook(signature, payload);

    expect(prisma.order.updateMany).toHaveBeenCalledWith({
      where: { id: 'order-1', paymentStatus: { not: 'PAID' } },
      data: expect.objectContaining({ paymentStatus: 'PAID', razorpayPaymentId: 'pay_123' }),
    });
  });
});
