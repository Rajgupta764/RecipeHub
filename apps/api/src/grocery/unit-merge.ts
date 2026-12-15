/**
 * Grocery aggregation math — SCHEMA §4.19 unit merge map + F1 serving scaling.
 * Pure functions so the merge rules are unit-testable (ROADMAP 6.7).
 */

export interface ScaledIngredient {
  ingredientId: string;
  name: string;
  /** Quantity already scaled by entry.servings / recipe.servings. */
  quantity: number;
  unit: string;
}

export interface AggregateLine {
  ingredientId: string | null;
  name: string;
  quantity: number | null;
  unit: string;
}

type Family = 'mass' | 'volume' | 'us' | 'count' | 'free' | 'raw';

/** Family of a unit; `count`/`free`/`raw` only merge with the exact same unit. */
export function unitFamily(unit: string): Family {
  const u = unit.trim().toLowerCase();
  if (u === 'g' || u === 'kg') return 'mass';
  if (u === 'ml' || u === 'l' || u === 'ltr' || u === 'liter' || u === 'litre') return 'volume';
  if (u === 'tsp' || u === 'tbsp' || u === 'cup' || u === 'cups') return 'us';
  if (u === 'piece' || u === 'pieces' || u === 'slice' || u === 'slices' || u === 'pinch') return 'count';
  if (u === 'to-taste' || u === 'to taste' || u === 'q.s.' || u === 'qs') return 'free';
  return 'raw';
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** F1 — scale an ingredient quantity to the planned servings. */
export function scaleQuantity(quantity: number, entryServings: number, recipeServings: number): number {
  if (recipeServings <= 0 || entryServings <= 0) {
    throw new Error('servings must be positive');
  }
  return (quantity * entryServings) / recipeServings;
}

/** Converts to the family base unit (g / ml / tsp); other families keep their unit. */
function toBase(quantity: number, unit: string): { base: number; baseUnit: string } {
  const u = unit.trim().toLowerCase();
  switch (unitFamily(unit)) {
    case 'mass':
      return { base: u === 'kg' ? quantity * 1000 : quantity, baseUnit: 'g' };
    case 'volume':
      return { base: u === 'l' || u === 'ltr' || u === 'liter' || u === 'litre' ? quantity * 1000 : quantity, baseUnit: 'ml' };
    case 'us':
      if (u === 'cup' || u === 'cups') return { base: quantity * 48, baseUnit: 'tsp' };
      if (u === 'tbsp') return { base: quantity * 3, baseUnit: 'tsp' };
      return { base: quantity, baseUnit: 'tsp' };
    default:
      return { base: quantity, baseUnit: unit };
  }
}

/** Friendly display: ≥1000 base → larger unit; tsp family → tbsp/cup steps. */
function fromBase(base: number, family: Family, originalUnit: string): { quantity: number; unit: string } {
  switch (family) {
    case 'mass':
      return base >= 1000
        ? { quantity: round2(base / 1000), unit: 'kg' }
        : { quantity: round2(base), unit: 'g' };
    case 'volume':
      return base >= 1000
        ? { quantity: round2(base / 1000), unit: 'l' }
        : { quantity: round2(base), unit: 'ml' };
    case 'us':
      if (base >= 48) return { quantity: round2(base / 48), unit: 'cup' };
      if (base >= 3) return { quantity: round2(base / 3), unit: 'tbsp' };
      return { quantity: round2(base), unit: 'tsp' };
    default:
      return { quantity: round2(base), unit: originalUnit };
  }
}

/**
 * F2 — same ingredient + same unit family → sum in base unit, display friendly.
 * Incompatible units for one ingredient stay as separate lines (no silent guessing).
 */
export function aggregateIngredients(lines: ScaledIngredient[]): AggregateLine[] {
  const groups = new Map<
    string,
    { ingredientId: string; name: string; base: number; family: Family; unit: string }
  >();

  for (const line of lines) {
    const family = unitFamily(line.unit);
    // Convertible families merge across units; others only with the exact same unit.
    const familyKey =
      family === 'mass' || family === 'volume' || family === 'us' ? family : `${family}:${line.unit}`;
    const key = `${line.ingredientId}|${familyKey}`;
    const { base, baseUnit } = toBase(line.quantity, line.unit);

    const existing = groups.get(key);
    if (existing) {
      existing.base += base;
    } else {
      groups.set(key, {
        ingredientId: line.ingredientId,
        name: line.name,
        base,
        family,
        unit: baseUnit,
      });
    }
  }

  return [...groups.values()].map((group) => {
    const display = fromBase(group.base, group.family, group.unit);
    return {
      ingredientId: group.ingredientId,
      name: group.name,
      quantity: display.quantity,
      unit: display.unit,
    };
  });
}
