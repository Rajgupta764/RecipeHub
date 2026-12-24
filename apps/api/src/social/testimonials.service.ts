import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

export interface TestimonialView {
  quote: string;
  stars: number;
  name: string;
  role: string;
  avatarUrl: string | null;
  recipeTitle: string;
}

/** Only substantial 4★+ reviews on public recipes become testimonials — the card renders the true star count. */
const MIN_REVIEW_CHARS = 20;
const MIN_STARS = 4;
const SCAN_LIMIT = 30;
const RESULT_LIMIT = 6;

@Injectable()
export class TestimonialsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Home "Loved by home cooks": real reviews from real cooks, newest first. */
  async list(): Promise<TestimonialView[]> {
    const ratings = await this.prisma.rating.findMany({
      where: {
        stars: { gte: MIN_STARS },
        review: { not: null },
        recipe: { visibility: 'PUBLIC', deletedAt: null },
      },
      orderBy: { createdAt: 'desc' },
      take: SCAN_LIMIT,
      select: {
        stars: true,
        review: true,
        user: { select: { name: true, username: true, avatarUrl: true } },
        recipe: { select: { title: true } },
      },
    });
    return ratings
      .filter((r) => (r.review ?? '').trim().length >= MIN_REVIEW_CHARS)
      .slice(0, RESULT_LIMIT)
      .map((r) => ({
        quote: (r.review ?? '').trim(),
        stars: r.stars,
        name: r.user.name,
        role: `@${r.user.username}`,
        avatarUrl: r.user.avatarUrl,
        recipeTitle: r.recipe.title,
      }));
  }
}
