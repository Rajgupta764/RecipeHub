export const ORDER_STATUSES = [
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'READY',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLED',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Who is asking for the change: the kitchen that owns the order, a platform
 * admin (same transition rights as the kitchen), or its customer. */
export type OrderActor = 'OWNER' | 'ADMIN' | 'CUSTOMER';

const OWNER_NEXT: Record<OrderStatus, readonly OrderStatus[]> = {
  PLACED: ['ACCEPTED', 'CANCELLED'],
  ACCEPTED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY'],
  READY: ['OUT_FOR_DELIVERY'],
  OUT_FOR_DELIVERY: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

const CUSTOMER_NEXT: Record<OrderStatus, readonly OrderStatus[]> = {
  PLACED: ['CANCELLED'],
  ACCEPTED: [],
  PREPARING: [],
  READY: [],
  OUT_FOR_DELIVERY: [],
  DELIVERED: [],
  CANCELLED: [],
};

function tableFor(actor: OrderActor): Record<OrderStatus, readonly OrderStatus[]> {
  return actor === 'CUSTOMER' ? CUSTOMER_NEXT : OWNER_NEXT;
}

/** Statuses this actor may move the order to right now (empty when terminal). */
export function nextStatuses(from: OrderStatus, actor: OrderActor): OrderStatus[] {
  return [...tableFor(actor)[from]];
}

/** Whether `actor` is allowed to move an order from `from` to `to`. */
export function canTransition(from: OrderStatus, to: OrderStatus, actor: OrderActor): boolean {
  return tableFor(actor)[from].includes(to);
}

/** True when the target is a legal next step for at least one actor — used to
 * tell "this step makes no sense" (400) from "not your call" (403). */
export function isReachableTransition(from: OrderStatus, to: OrderStatus): boolean {
  return OWNER_NEXT[from].includes(to) || CUSTOMER_NEXT[from].includes(to);
}

/** Terminal orders can never change again. */
export function isTerminal(status: OrderStatus): boolean {
  return OWNER_NEXT[status].length === 0 && CUSTOMER_NEXT[status].length === 0;
}
