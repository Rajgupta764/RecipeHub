/** One row of a recipe's ingredient list as needed for scoring (ROADMAP 4.1). */
export interface RecipeIngredientLite {
  ingredientId: string;
  name: string;
  isStaple: boolean;
  category?: string | null;
}

export interface MatchOptions {
  isAssumed?: (ingredient: RecipeIngredientLite) => boolean;
}

export interface MatchResult {
  matched: number;
  total: number;
  percent: number;
  missing: string[];
  matchedNames: string[];
}

/**
 * Pure match calculator (FEATURES C1).
 *
 * - Staples (salt, water, oil, sugar…) never count toward the denominator.
 * - A recipe that needs only staples cannot be scored → returns null (excluded).
 * - `percent = round(matched / required * 100)`; `missing` lists the required
 *   ingredient names the user does not have, in recipe order.
 */
export function computeMatch(
  ingredients: readonly RecipeIngredientLite[],
  userIngredientIds: ReadonlySet<string>,
  options: MatchOptions = {},
): MatchResult | null {
  const required = ingredients.filter(
    (i) => !i.isStaple && !(options.isAssumed?.(i) ?? false),
  );
  if (required.length === 0) return null;

  const matchedRows = required.filter((i) => userIngredientIds.has(i.ingredientId));
  return {
    matched: matchedRows.length,
    total: required.length,
    percent: Math.round((matchedRows.length / required.length) * 100),
    missing: required
      .filter((i) => !userIngredientIds.has(i.ingredientId))
      .map((i) => i.name),
    matchedNames: matchedRows.map((i) => i.name),
  };
}
