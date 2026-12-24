import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { ReviewsService } from './reviews.service.js';

function makeService(options: {
  stars: number[];
  flagged?: boolean;
  pendingReports?: number;
}) {
  const prisma = {
    dish: {
      findUnique: vi.fn().mockResolvedValue({
        id: 'dish_1',
        flaggedForReview: options.flagged ?? false,
        flagReason: options.flagged ? 'old reason' : null,
      }),
      update: vi.fn().mockResolvedValue({}),
    },
    dishReview: {
      findMany: vi
        .fn()
        .mockResolvedValue(options.stars.map((stars, i) => ({ id: `rev_${i}`, stars }))),
    },
    report: { count: vi.fn().mockResolvedValue(options.pendingReports ?? 0) },
  };
  return {
    prisma,
    service: new ReviewsService(prisma as unknown as PrismaService),
  };
}

describe('ReviewsService.refreshDishFlag', () => {
  it('flags a dish below 2.5 stars with at least 5 recent verified reviews', async () => {
    const { prisma, service } = makeService({ stars: [1, 1, 2, 2, 2] });
    await service.refreshDishFlag('dish_1');
    expect(prisma.dish.update).toHaveBeenCalledWith({
      where: { id: 'dish_1' },
      data: {
        flaggedForReview: true,
        flagReason: 'Low rating: 1.6★ from 5 verified reviews in 30 days',
        flaggedAt: expect.any(Date),
      },
    });
  });

  it('does not flag a poorly rated dish with fewer than 5 reviews', async () => {
    const { prisma, service } = makeService({ stars: [1, 1, 1, 1] });
    await service.refreshDishFlag('dish_1');
    expect(prisma.dish.update).not.toHaveBeenCalled();
  });

  it('flags when 3 pending reports target visible reviews', async () => {
    const { prisma, service } = makeService({ stars: [5, 5], pendingReports: 3 });
    await service.refreshDishFlag('dish_1');
    expect(prisma.dish.update).toHaveBeenCalledWith({
      where: { id: 'dish_1' },
      data: {
        flaggedForReview: true,
        flagReason: '3 pending reports on its reviews',
        flaggedAt: expect.any(Date),
      },
    });
  });

  it('clears a previous flag when ratings and reports recover', async () => {
    const { prisma, service } = makeService({ stars: [5, 4, 5, 4, 5], flagged: true });
    await service.refreshDishFlag('dish_1');
    expect(prisma.dish.update).toHaveBeenCalledWith({
      where: { id: 'dish_1' },
      data: { flaggedForReview: false, flagReason: null, flaggedAt: null },
    });
  });

  it('keeps the original flaggedAt timestamp while the flag remains active', async () => {
    const { prisma, service } = makeService({ stars: [1, 1, 1, 1, 1], flagged: true });
    await service.refreshDishFlag('dish_1');
    expect(prisma.dish.update).toHaveBeenCalledWith({
      where: { id: 'dish_1' },
      data: {
        flaggedForReview: true,
        flagReason: 'Low rating: 1.0★ from 5 verified reviews in 30 days',
      },
    });
  });
});
