import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

function normalize(name: string): string {
  return name.toLowerCase().trim().replace(/\s+/g, ' ');
}

export interface ResolvedIngredient {
  input: string;
  ingredientId: string;
  name: string;
  via: 'id' | 'name' | 'alias' | 'fuzzy';
}

/**
 * Maps raw user inputs to catalog ids (ROADMAP 4.2, FEATURES C1/FR-3.2, 3.9):
 * explicit id → exact normalized name → alias ("aloo" → Potato) →
 * pg_trgm similarity fallback. Unresolvable inputs are ignored — they simply
 * cannot match any `recipe_ingredients` row.
 */
@Injectable()
export class IngredientResolverService {
  constructor(private readonly prisma: PrismaService) {}

  async resolve(inputs: readonly string[]): Promise<{
    ids: Set<string>;
    resolved: ResolvedIngredient[];
  }> {
    const ids = new Set<string>();
    const resolved: ResolvedIngredient[] = [];

    for (const raw of inputs) {
      const input = raw.trim();
      if (!input) continue;

      const byId = await this.prisma.ingredient.findUnique({
        where: { id: input },
        select: { id: true, name: true },
      });
      if (byId) {
        ids.add(byId.id);
        resolved.push({ input, ingredientId: byId.id, name: byId.name, via: 'id' });
        continue;
      }

      const normalized = normalize(input);
      const byName = await this.prisma.ingredient.findUnique({
        where: { normalizedName: normalized },
        select: { id: true, name: true },
      });
      if (byName) {
        ids.add(byName.id);
        resolved.push({ input, ingredientId: byName.id, name: byName.name, via: 'name' });
        continue;
      }

      const byAlias = await this.prisma.ingredientAlias.findUnique({
        where: { alias: normalized },
        select: { ingredientId: true, ingredient: { select: { name: true } } },
      });
      if (byAlias) {
        ids.add(byAlias.ingredientId);
        resolved.push({
          input,
          ingredientId: byAlias.ingredientId,
          name: byAlias.ingredient.name,
          via: 'alias',
        });
        continue;
      }

      const fuzzy = await this.fuzzyMatch(normalized);
      if (fuzzy) {
        ids.add(fuzzy.id);
        resolved.push({ input, ingredientId: fuzzy.id, name: fuzzy.name, via: 'fuzzy' });
      }
    }

    return { ids, resolved };
  }

  /** Trigram fallback: closest catalog name within similarity ≥ 0.3. */
  private async fuzzyMatch(normalized: string): Promise<{ id: string; name: string } | null> {
    const rows = await this.prisma.$queryRaw<{ id: string; name: string }[]>`
      SELECT id, name FROM ingredients
      WHERE similarity(lower(name), lower(${normalized})) >= 0.3
      ORDER BY similarity(lower(name), lower(${normalized})) DESC
      LIMIT 1`;
    return rows[0] ?? null;
  }
}
