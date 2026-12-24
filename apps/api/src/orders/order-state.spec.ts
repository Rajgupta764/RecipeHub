import { describe, expect, it } from 'vitest';
import {
  canTransition,
  isReachableTransition,
  isTerminal,
  nextStatuses,
  ORDER_STATUSES,
  type OrderStatus,
} from './order-state.js';

describe('order-state machine', () => {
  it('lets the kitchen walk an order through the full happy path', () => {
    const path: OrderStatus[] = [
      'PLACED',
      'ACCEPTED',
      'PREPARING',
      'READY',
      'OUT_FOR_DELIVERY',
      'DELIVERED',
    ];
    for (let i = 0; i < path.length - 1; i++) {
      expect(canTransition(path[i], path[i + 1], 'OWNER')).toBe(true);
    }
    expect(nextStatuses('PLACED', 'OWNER')).toEqual(['ACCEPTED', 'CANCELLED']);
    expect(nextStatuses('READY', 'OWNER')).toEqual(['OUT_FOR_DELIVERY']);
  });

  it('gives platform admins the same transition rights as the kitchen', () => {
    expect(nextStatuses('PLACED', 'ADMIN')).toEqual(['ACCEPTED', 'CANCELLED']);
    expect(nextStatuses('ACCEPTED', 'ADMIN')).toEqual(['PREPARING', 'CANCELLED']);
    expect(canTransition('PREPARING', 'READY', 'ADMIN')).toBe(true);
    expect(canTransition('OUT_FOR_DELIVERY', 'DELIVERED', 'ADMIN')).toBe(true);
    expect(canTransition('DELIVERED', 'CANCELLED', 'ADMIN')).toBe(false);
  });

  it('lets the kitchen cancel only before cooking starts', () => {
    expect(canTransition('PLACED', 'CANCELLED', 'OWNER')).toBe(true);
    expect(canTransition('ACCEPTED', 'CANCELLED', 'OWNER')).toBe(true);
    for (const status of ['PREPARING', 'READY', 'OUT_FOR_DELIVERY'] as const) {
      expect(canTransition(status, 'CANCELLED', 'OWNER')).toBe(false);
    }
  });

  it('lets the customer cancel only while the order is still PLACED', () => {
    expect(canTransition('PLACED', 'CANCELLED', 'CUSTOMER')).toBe(true);
    expect(nextStatuses('PLACED', 'CUSTOMER')).toEqual(['CANCELLED']);
    for (const status of ORDER_STATUSES.filter((s) => s !== 'PLACED')) {
      expect(nextStatuses(status, 'CUSTOMER')).toEqual([]);
    }
  });

  it('never allows the customer to advance the kitchen side', () => {
    expect(canTransition('PLACED', 'ACCEPTED', 'CUSTOMER')).toBe(false);
    expect(canTransition('ACCEPTED', 'PREPARING', 'CUSTOMER')).toBe(false);
    expect(isReachableTransition('PLACED', 'ACCEPTED')).toBe(true);
  });

  it('rejects skipped or backward steps for both actors', () => {
    expect(canTransition('PLACED', 'PREPARING', 'OWNER')).toBe(false);
    expect(canTransition('DELIVERED', 'PLACED', 'OWNER')).toBe(false);
    expect(canTransition('CANCELLED', 'ACCEPTED', 'OWNER')).toBe(false);
    expect(isReachableTransition('PLACED', 'PREPARING')).toBe(false);
    expect(isReachableTransition('DELIVERED', 'ACCEPTED')).toBe(false);
  });

  it('treats DELIVERED and CANCELLED as terminal', () => {
    for (const status of ['DELIVERED', 'CANCELLED'] as const) {
      expect(isTerminal(status)).toBe(true);
      expect(nextStatuses(status, 'OWNER')).toEqual([]);
      expect(nextStatuses(status, 'CUSTOMER')).toEqual([]);
    }
    for (const status of ['PLACED', 'ACCEPTED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY'] as const) {
      expect(isTerminal(status)).toBe(false);
    }
  });

  it('returns fresh arrays so callers cannot mutate the transition tables', () => {
    const next = nextStatuses('PLACED', 'OWNER');
    next.push('DELIVERED');
    expect(nextStatuses('PLACED', 'OWNER')).toEqual(['ACCEPTED', 'CANCELLED']);
  });
});
