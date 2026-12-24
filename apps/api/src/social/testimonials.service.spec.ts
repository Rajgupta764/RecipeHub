import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestimonialsService } from './testimonials.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';

describe('TestimonialsService', () => {
  let prisma: { rating: { findMany: ReturnType<typeof vi.fn> } };
  let service: TestimonialsService;

  const row = (review: string, overrides: Record<string, unknown> = {}) => ({
    review,
    stars: 5,
    user: { name: 'Chef Arjun', username: 'demo_chef', avatarUrl: null },
    recipe: { title: 'Veg Pulao' },
    ...overrides,
  });

  beforeEach(() => {
    prisma = { rating: { findMany: vi.fn() } };
    service = new TestimonialsService(prisma as unknown as PrismaService);
  });

  it('asks Prisma only for substantial 4★+ reviews on public recipes', async () => {
    prisma.rating.findMany.mockResolvedValue([]);

    await service.list();

    expect(prisma.rating.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          stars: { gte: 4 },
          review: { not: null },
          recipe: { visibility: 'PUBLIC', deletedAt: null },
        }),
        take: 30,
      }),
    );
  });

  it('maps rows to the shape the home page renders, keeping the true star count', async () => {
    prisma.rating.findMany.mockResolvedValue([
      row('The rice came out fluffy and the spices were spot on — a weeknight winner.', {
        stars: 4,
      }),
    ]);

    const result = await service.list();

    expect(result).toEqual([
      {
        quote: 'The rice came out fluffy and the spices were spot on — a weeknight winner.',
        stars: 4,
        name: 'Chef Arjun',
        role: '@demo_chef',
        avatarUrl: null,
        recipeTitle: 'Veg Pulao',
      },
    ]);
  });

  it('drops junk/short reviews and trims real ones', async () => {
    prisma.rating.findMany.mockResolvedValue([
      row('g'),
      row('   '),
      row('  Absolutely perfect paneer butter masala, the cashew tip is a keeper.  '),
    ]);

    const result = await service.list();

    expect(result).toHaveLength(1);
    expect(result[0].quote).toBe('Absolutely perfect paneer butter masala, the cashew tip is a keeper.');
  });

  it('caps the list at 6 testimonials', async () => {
    prisma.rating.findMany.mockResolvedValue(
      Array.from({ length: 10 }, (_, i) =>
        row(`Review number ${i} with enough characters to pass the length filter.`),
      ),
    );

    const result = await service.list();

    expect(result).toHaveLength(6);
  });
});
