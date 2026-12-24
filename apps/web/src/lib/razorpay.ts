import type { InitiatedPayment } from './marketplace';

interface RazorpayResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayInstance {
  open(): void;
  on(event: 'payment.failed', handler: (response: { error?: { description?: string } }) => void): void;
}

interface RazorpayConstructor {
  new (options: {
    key: string;
    amount: number;
    currency: string;
    name: string;
    description: string;
    order_id: string;
    prefill?: { name?: string; contact?: string };
    theme?: { color?: string };
    handler: (response: RazorpayResponse) => void;
    modal?: { ondismiss?: () => void };
  }): RazorpayInstance;
}

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

let scriptPromise: Promise<void> | null = null;

function loadRazorpayScript(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error('Could not load the payment window. Check your connection and try again.'));
    };
    document.body.appendChild(script);
  });
  return scriptPromise;
}

export async function openRazorpayCheckout(
  payment: InitiatedPayment,
  customer: { name?: string; contact?: string },
): Promise<RazorpayResponse | null> {
  await loadRazorpayScript();
  const Razorpay = window.Razorpay;
  if (!Razorpay) throw new Error('Payment window is unavailable');

  return new Promise((resolve, reject) => {
    let settled = false;
    const settle = (value: RazorpayResponse | null) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };

    const checkout = new Razorpay({
      key: payment.keyId,
      amount: payment.amount,
      currency: payment.currency,
      name: 'RecipeHub',
      description: `Order at ${payment.kitchenName}`,
      order_id: payment.razorpayOrderId,
      prefill: customer,
      theme: { color: '#1f4d3a' },
      handler: (response) => settle(response),
      modal: { ondismiss: () => settle(null) },
    });
    checkout.on('payment.failed', (response) => {
      if (!settled) {
        settled = true;
        reject(new Error(response.error?.description ?? 'Payment failed'));
      }
    });
    checkout.open();
  });
}
