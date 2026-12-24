/**
 * Shared quantity formatting for recipe pages, the planner, search results and
 * grocery lists. The API stores raw numbers; every quantity a cook reads on
 * screen goes through here so decimals like 0.3 or 0.33 never reach the UI.
 */

export interface FormatQuantityOptions {
  /** Ingredient name — enables the ½ allowance for large items. */
  name?: string;
  /** Staples (salt, pepper) in tiny amounts read as "to taste". */
  isStaple?: boolean;
}

export interface FormattedIngredient {
  /** Quantity + unit text, e.g. "1½ cups", "a pinch", "to taste", "3". */
  amount: string;
  /** Display name, pluralised for countable pieces ("3 Potatoes"). */
  name: string;
}

export interface IngredientQuantityInput {
  name: string;
  quantity: number;
  unit: string;
  isStaple?: boolean;
}

const FRACTION_CANDIDATES: ReadonlyArray<readonly [number, string]> = [
  [0, ''],
  [1 / 8, '⅛'],
  [1 / 4, '¼'],
  [1 / 3, '⅓'],
  [1 / 2, '½'],
  [2 / 3, '⅔'],
  [3 / 4, '¾'],
  [1, ''],
];

/** Whole items that may be split in half; all other counted items stay whole. */
const HALF_ALLOWED = ['onion', 'cabbage', 'cauliflower'];

const LAST_WORD_PLURALS: Record<string, string> = {
  potato: 'potatoes',
  tomato: 'tomatoes',
  chilli: 'chillies',
  chili: 'chilies',
  leaf: 'leaves',
  leaves: 'leaves',
  garlic: 'garlic cloves',
  cardamom: 'cardamom pods',
  bread: 'bread slices',
};

function normalizeUnit(unit: string): string {
  return unit.trim().toLowerCase();
}

function trimNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 10) / 10);
}

function isLargeCountable(name: string): boolean {
  const lower = name.trim().toLowerCase();
  return HALF_ALLOWED.some((item) => lower === item || lower.endsWith(` ${item}`));
}

function roundToStep(value: number, step: number): number {
  return Math.round(value / step) * step;
}

/** Rounds a positive value to the nearest practical unicode fraction. */
export function formatFraction(value: number): { text: string; numeric: number } {
  const safe = Number.isFinite(value) && value > 0 ? value : 0;
  const whole = Math.floor(safe + 1e-9);
  const frac = safe - whole;

  let bestValue = 0;
  let bestGlyph = '';
  let bestDiff = Infinity;
  for (const [candidate, glyph] of FRACTION_CANDIDATES) {
    const diff = Math.abs(frac - candidate);
    if (diff < bestDiff - 1e-9) {
      bestDiff = diff;
      bestValue = candidate;
      bestGlyph = glyph;
    }
  }

  let wholePart = whole;
  if (bestValue === 1) {
    wholePart += 1;
    bestGlyph = '';
  }
  if (wholePart === 0 && bestGlyph === '') {
    bestValue = 1 / 8;
    bestGlyph = '⅛';
  }

  return { text: `${wholePart > 0 ? wholePart : ''}${bestGlyph}`, numeric: wholePart + bestValue };
}

function formatMassOrVolume(base: number, kind: 'g' | 'ml'): string {
  const bigUnit = kind === 'g' ? 'kg' : 'l';
  if (base >= 1000) {
    const big = Math.round((base / 1000) * 10) / 10;
    const text = Number.isInteger(big) ? String(big) : big.toFixed(1);
    return `${text} ${bigUnit}`;
  }

  let rounded: number;
  if (base < 50) rounded = Math.max(5, roundToStep(base, 5));
  else if (base <= 500) rounded = roundToStep(base, 10);
  else rounded = roundToStep(base, 25);

  if (rounded >= 1000) {
    return `${trimNumber(Math.round((rounded / 1000) * 10) / 10)} ${bigUnit}`;
  }
  return `${rounded} ${kind}`;
}

function formatCount(quantity: number, name: string): { text: string; numeric: number } {
  if (isLargeCountable(name)) {
    const halves = Math.max(1, Math.round(quantity * 2)) / 2;
    let text: string;
    if (Number.isInteger(halves)) text = String(halves);
    else if (halves < 1) text = '½';
    else text = `${Math.floor(halves)}½`;
    return { text, numeric: halves };
  }
  const numeric = Math.max(1, Math.round(quantity));
  return { text: String(numeric), numeric };
}

function isTinyStapleAmount(quantity: number, unit: string): boolean {
  switch (unit) {
    case 'tsp':
      return quantity < 0.25;
    case 'tbsp':
      return quantity * 3 < 0.25;
    case 'cup':
    case 'cups':
      return quantity * 48 < 0.25;
    case 'pinch':
      return true;
    case 'g':
      return quantity < 3;
    case 'kg':
      return quantity * 1000 < 3;
    case 'ml':
      return quantity < 3;
    case 'l':
    case 'ltr':
    case 'liter':
    case 'litre':
      return quantity * 1000 < 3;
    default:
      return false;
  }
}

function isSeasoning(name: string): boolean {
  return /(^|\s)(salt|pepper)(\s|$)/.test(name.trim().toLowerCase());
}

function usUnitLabel(unit: string, numeric: number): string {
  if (unit === 'cup' || unit === 'cups') return numeric > 1 + 1e-9 ? 'cups' : 'cup';
  return unit;
}

/**
 * Formats one raw quantity + unit for display.
 * US measures → nearest unicode fraction; grams/ml → 5/10/25 steps and kg/l at
 * 1000; pieces → whole numbers (½ only for onion/cabbage/cauliflower); tiny
 * spoonfuls → "a pinch"; tiny staple amounts → "to taste".
 */
export function formatQuantity(quantity: number, unit: string, options: FormatQuantityOptions = {}): string {
  const u = normalizeUnit(unit);
  const safe = Number.isFinite(quantity) ? quantity : 0;

  if (u === 'to-taste' || u === 'to taste' || u === 'q.s.' || u === 'qs') return 'to taste';

  const staple = options.isStaple === true || isSeasoning(options.name ?? '');
  if (staple && isTinyStapleAmount(safe, u)) return 'to taste';

  switch (u) {
    case 'tsp': {
      if (safe < 1 / 8) return 'a pinch';
      return `${formatFraction(safe).text} tsp`;
    }
    case 'tbsp':
    case 'cup':
    case 'cups': {
      const fraction = formatFraction(safe);
      return `${fraction.text} ${usUnitLabel(u, fraction.numeric)}`;
    }
    case 'g':
    case 'kg':
      return formatMassOrVolume(u === 'kg' ? safe * 1000 : safe, 'g');
    case 'ml':
    case 'l':
    case 'ltr':
    case 'liter':
    case 'litre':
      return formatMassOrVolume(u === 'ml' ? safe : safe * 1000, 'ml');
    case 'piece':
    case 'pieces':
      return formatCount(safe, options.name ?? '').text;
    case 'slice':
    case 'slices': {
      const slices = Math.max(1, Math.round(safe));
      return `${slices} ${slices === 1 ? 'slice' : 'slices'}`;
    }
    case 'pinch': {
      if (safe <= 1.25) return 'a pinch';
      return `${Math.max(2, Math.round(safe))} pinches`;
    }
    default: {
      const trimmed = unit.trim();
      return trimmed ? `${trimNumber(safe)} ${trimmed}` : trimNumber(safe);
    }
  }
}

function matchCase(original: string, replacement: string): string {
  if (!original || original[0] !== original[0].toUpperCase()) return replacement;
  return replacement[0].toUpperCase() + replacement.slice(1);
}

/** "Potato" + 3 → "Potatoes"; "Green Chilli" + 4 → "Green Chillies"; 1 stays singular. */
export function pluralizeIngredient(name: string, count: number): string {
  const trimmed = name.trim();
  if (!trimmed || !(count > 1 + 1e-9)) return name;

  const words = trimmed.split(/\s+/);
  const last = words[words.length - 1];
  const lastLower = last.toLowerCase();

  let pluralLast: string;
  if (LAST_WORD_PLURALS[lastLower]) pluralLast = matchCase(last, LAST_WORD_PLURALS[lastLower]);
  else if (/(s|x|z|ch|sh)$/i.test(lastLower)) pluralLast = `${last}es`;
  else if (/[^aeiou]y$/i.test(lastLower)) pluralLast = `${last.slice(0, -1)}ies`;
  else pluralLast = `${last}s`;

  words[words.length - 1] = pluralLast;
  return words.join(' ');
}

/** Full ingredient line: formatted amount + naturally pluralised name. */
export function formatIngredientLine(input: IngredientQuantityInput): FormattedIngredient {
  const u = normalizeUnit(input.unit);
  const amount = formatQuantity(input.quantity, input.unit, {
    name: input.name,
    isStaple: input.isStaple,
  });

  if (u === 'piece' || u === 'pieces') {
    const count = formatCount(Number.isFinite(input.quantity) ? input.quantity : 0, input.name).numeric;
    return { amount, name: pluralizeIngredient(input.name, count) };
  }
  return { amount, name: input.name };
}
