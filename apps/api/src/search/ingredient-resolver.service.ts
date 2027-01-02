import { Injectable } from '@nestjs/common';
import { PANTRY_VARIANTS } from '../ai/pantry-policy.js';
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

export interface ResolvedIngredientGroup {
  input: string;
  ingredientIds: string[];
  names: string[];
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
      const match = await this.resolveOne(input);
      if (!match) continue;
      ids.add(match.ingredientId);
      resolved.push(match);
    }

    return { ids, resolved };
  }

  async resolveGroups(inputs: readonly string[]): Promise<{
    ids: Set<string>;
    groups: ResolvedIngredientGroup[];
  }> {
    const ids = new Set<string>();
    const groups: ResolvedIngredientGroup[] = [];
    const seen = new Set<string>();

    for (const raw of inputs) {
      const input = raw.trim();
      if (!input) continue;
      const match = await this.resolveOne(input);
      if (!match) continue;

      const groupIds = new Set<string>([match.ingredientId]);
      const names = [match.name];
      const variants = PANTRY_VARIANTS[normalize(match.name)] ?? [];
      for (const variant of variants) {
        const row = await this.prisma.ingredient.findUnique({
          where: { normalizedName: normalize(variant) },
          select: { id: true, name: true },
        });
        if (row && !groupIds.has(row.id)) {
          groupIds.add(row.id);
          names.push(row.name);
        }
      }

      const key = [...groupIds].sort().join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      for (const id of groupIds) ids.add(id);
      groups.push({ input: match.input, ingredientIds: [...groupIds], names });
    }

    return { ids, groups };
  }

  private async resolveOne(input: string): Promise<ResolvedIngredient | null> {
    const byId = await this.prisma.ingredient.findUnique({
      where: { id: input },
      select: { id: true, name: true },
    });
    if (byId) {
      return { input, ingredientId: byId.id, name: byId.name, via: 'id' };
    }

    const normalized = normalize(input);
    const byName = await this.prisma.ingredient.findUnique({
      where: { normalizedName: normalized },
      select: { id: true, name: true },
    });
    if (byName) {
      return { input, ingredientId: byName.id, name: byName.name, via: 'name' };
    }

    const byAlias = await this.prisma.ingredientAlias.findUnique({
      where: { alias: normalized },
      select: { ingredientId: true, ingredient: { select: { name: true } } },
    });
    if (byAlias) {
      return {
        input,
        ingredientId: byAlias.ingredientId,
        name: byAlias.ingredient.name,
        via: 'alias',
      };
    }

    const fuzzy = await this.fuzzyMatch(normalized);
    if (fuzzy) {
      return { input, ingredientId: fuzzy.id, name: fuzzy.name, via: 'fuzzy' };
    }
    return null;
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
