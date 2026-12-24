import { api } from './api';
import { formatIngredientLine } from './quantity';

export type MealSlot = 'BREAKFAST' | 'LUNCH' | 'DINNER';

export const MEAL_SLOTS: MealSlot[] = ['BREAKFAST', 'LUNCH', 'DINNER'];

/** Each planner slot draws from one recipe category in the Add Recipe picker. */
export const SLOT_CATEGORY: Record<MealSlot, { label: string; slug: string }> = {
  BREAKFAST: { label: 'Breakfast', slug: 'breakfast' },
  LUNCH: { label: 'Lunch', slug: 'lunch' },
  DINNER: { label: 'Dinner', slug: 'dinner' },
};

/** Picks the matching slot for a recipe's category, defaulting to dinner. */
export function slotForCategory(categorySlug?: string | null): MealSlot {
  const slug = (categorySlug ?? '').trim().toLowerCase();
  if (slug === 'breakfast') return 'BREAKFAST';
  if (slug === 'lunch') return 'LUNCH';
  return 'DINNER';
}

export interface PlanEntry {
  id: string;
  date: string;
  slot: MealSlot;
  recipeId: string;
  servings: number;
  completed: boolean;
  recipe: {
    id: string;
    slug: string;
    title: string;
    coverImageUrl: string | null;
    servings: number;
    isVeg: boolean;
    kcalPerServing: number;
    proteinPerServing: number;
    category: { name: string; slug: string };
  };
}

export interface WeekPlan {
  id: string;
  weekStart: string;
  entries: PlanEntry[];
}

export interface PlanWeekSummary {
  id: string;
  weekStart: string;
  entryCount: number;
  completedCount: number;
}

export interface GroceryOrigin {
  title: string;
  slug: string;
}

export interface GroceryItem {
  id: string;
  ingredientId: string | null;
  name: string;
  quantity: number | null;
  unit: string | null;
  source: 'GENERATED' | 'MANUAL';
  checked: boolean;
  position: number;
  category: string | null;
  origins: GroceryOrigin[];
}

export interface GroceryList {
  id: string;
  weekStart: string;
  mealPlanId: string | null;
  items: GroceryItem[];
}

// ---------------------------------------------------------------- fetching
export function fetchWeekPlan(weekStart: string): Promise<WeekPlan> {
  return api.get<WeekPlan>('/meal-plans', { params: { weekStart } }).then((r) => r.data);
}

export function fetchPlanHistory(): Promise<{ items: PlanWeekSummary[] }> {
  return api.get<{ items: PlanWeekSummary[] }>('/meal-plans').then((r) => r.data);
}

/** F3 — 404 until the list has been generated for the week. */
export function fetchGroceryList(weekStart: string): Promise<GroceryList> {
  return api.get<GroceryList>('/grocery-lists', { params: { weekStart } }).then((r) => r.data);
}

// -------------------------------------------------------------- mutations
export interface EntryInput {
  date: string;
  slot: MealSlot;
  recipeId: string;
  servings: number;
}

export function upsertPlanEntry(planId: string, input: EntryInput): Promise<{ entry: PlanEntry }> {
  return api.put<{ entry: PlanEntry }>(`/meal-plans/${planId}/entries`, input).then((r) => r.data);
}

export function deletePlanEntry(planId: string, date: string, slot: MealSlot): Promise<void> {
  return api.delete(`/meal-plans/${planId}/entries`, { params: { date, slot } }).then(() => undefined);
}

export function setPlanEntryCompleted(
  planId: string,
  input: { date: string; slot: MealSlot; completed: boolean },
): Promise<{ entry: PlanEntry }> {
  return api
    .patch<{ entry: PlanEntry }>(`/meal-plans/${planId}/entries/complete`, input)
    .then((r) => r.data);
}

export function generateGroceryList(mealPlanId: string): Promise<GroceryList> {
  return api.post<GroceryList>('/grocery-lists/from-plan', { mealPlanId }).then((r) => r.data);
}

export function setGroceryItemChecked(id: string, checked: boolean): Promise<{ id: string; checked: boolean }> {
  return api.patch<{ id: string; checked: boolean }>(`/grocery-items/${id}`, { checked }).then((r) => r.data);
}

export function addGroceryItem(
  listId: string,
  input: { name: string; quantity?: number; unit?: string },
): Promise<{ item: GroceryItem }> {
  return api.post<{ item: GroceryItem }>(`/grocery-lists/${listId}/items`, input).then((r) => r.data);
}

export function removeGroceryItem(id: string): Promise<void> {
  return api.delete(`/grocery-items/${id}`).then(() => undefined);
}

// ------------------------------------------------------------ date helpers
const DAY_MS = 86_400_000;

function parseDay(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function toDayStr(date: Date): string {
  const y = String(date.getUTCFullYear()).padStart(4, '0');
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** UTC date-only add — safe across timezones for YYYY-MM-DD strings. */
export function addDays(dateStr: string, days: number): string {
  return toDayStr(new Date(parseDay(dateStr).getTime() + days * DAY_MS));
}

/** Monday of the week containing today (local calendar day). */
export function mondayOfToday(): string {
  const now = new Date();
  const utcToday = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const dow = utcToday.getUTCDay(); // 0 Sun .. 6 Sat
  const back = dow === 0 ? 6 : dow - 1;
  return toDayStr(new Date(utcToday.getTime() - back * DAY_MS));
}

export function isToday(dateStr: string): boolean {
  const now = new Date();
  return dateStr === toDayStr(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
}

/** Mon 14 */
export function formatDay(dateStr: string): string {
  const date = parseDay(dateStr);
  const weekday = date.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' });
  return `${weekday} ${date.getUTCDate()}`;
}

/** DESIGN §5.5 — "14–20 Dec" week label. */
export function formatWeekRange(weekStart: string): string {
  const start = parseDay(weekStart);
  const end = parseDay(addDays(weekStart, 6));
  const startMonth = start.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' });
  const endMonth = end.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' });
  if (startMonth === endMonth) return `${start.getUTCDate()}–${end.getUTCDate()} ${endMonth}`;
  return `${start.getUTCDate()} ${startMonth} – ${end.getUTCDate()} ${endMonth}`;
}

/** "14 – 20 Dec, 2026" — week switcher label (spaces + year). */
export function formatWeekRangeFull(weekStart: string): string {
  const start = parseDay(weekStart);
  const end = parseDay(addDays(weekStart, 6));
  const month = end.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' });
  const startMonth = start.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' });
  const year = end.getUTCFullYear();
  if (startMonth === month) {
    return `${start.getUTCDate()} – ${end.getUTCDate()} ${month}, ${year}`;
  }
  return `${start.getUTCDate()} ${startMonth} – ${end.getUTCDate()} ${month}, ${year}`;
}

/** "Mon" — short weekday name for a day header. */
export function dayName(dateStr: string): string {
  return parseDay(dateStr).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' });
}

/** "14" — day-of-month number for a day header. */
export function dayNumber(dateStr: string): number {
  return parseDay(dateStr).getUTCDate();
}

/** "Today · Thu 17" — the Today pill label computed from the real date. */
export function todayPillLabel(): string {
  const now = new Date();
  const utc = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const weekday = utc.toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' });
  return `Today · ${weekday} ${utc.getUTCDate()}`;
}

// ------------------------------------------------------------- nutrition
/** D15 — weekly totals from planned recipes (kcal/protein × servings). */
export function sumNutrition(entries: PlanEntry[]): { kcal: number; protein: number } {
  return entries.reduce(
    (acc, entry) => ({
      kcal: acc.kcal + entry.recipe.kcalPerServing * entry.servings,
      protein: acc.protein + entry.recipe.proteinPerServing * entry.servings,
    }),
    { kcal: 0, protein: 0 },
  );
}

// ------------------------------------------------------------- grocery UI
/** E17 — display unit labels (piece → pcs, etc.). */
const UNIT_LABELS: Record<string, string> = {
  piece: 'pcs',
  pieces: 'pcs',
  pc: 'pcs',
  g: 'g',
  kg: 'kg',
  ml: 'ml',
  l: 'l',
  tsp: 'tsp',
  tbsp: 'tbsp',
  cup: 'cup',
  cups: 'cup',
  bunch: 'bunch',
};

export function unitLabel(unit: string | null): string {
  if (!unit) return '';
  return UNIT_LABELS[unit.trim().toLowerCase()] ?? unit;
}

/** E17 — "Tomato – 4" / "Milk – 1 l" (name first, en dash, formatted amount). */
export function formatGroceryItem(item: GroceryItem): string {
  if (item.quantity === null) {
    const unit = unitLabel(item.unit);
    return unit ? `${item.name} – ${unit}` : item.name;
  }
  const { amount, name } = formatIngredientLine({
    name: item.name,
    quantity: item.quantity,
    unit: item.unit ?? '',
  });
  return `${name} – ${amount}`;
}

/** E16 — collapse ingredient categories into the reference grocery groups. */
export const GROCERY_GROUPS = [
  'Vegetables',
  'Fruits',
  'Grains',
  'Dairy',
  'Pulses',
  'Spices',
  'Pantry',
  'Others',
] as const;

export type GroceryGroup = (typeof GROCERY_GROUPS)[number];

export function groceryGroup(category: string | null): GroceryGroup {
  switch ((category ?? '').toLowerCase()) {
    case 'vegetable':
      return 'Vegetables';
    case 'fruit':
      return 'Fruits';
    case 'grain':
      return 'Grains';
    case 'dairy':
      return 'Dairy';
    case 'pulse':
      return 'Pulses';
    case 'spice':
      return 'Spices';
    case 'baking':
    case 'condiment':
    case 'oil':
    case 'sweetener':
    case 'liquid':
    case 'nut':
    case 'seed':
      return 'Pantry';
    default:
      return 'Others';
  }
}

/** Group items, A–Z within each group, in the reference group order. */
export function groupGroceryItems(items: GroceryItem[]): { group: GroceryGroup; items: GroceryItem[] }[] {
  const buckets = new Map<GroceryGroup, GroceryItem[]>();
  for (const item of items) {
    const group = groceryGroup(item.category);
    const list = buckets.get(group) ?? [];
    list.push(item);
    buckets.set(group, list);
  }
  return GROCERY_GROUPS.filter((group) => buckets.has(group)).map((group) => ({
    group,
    items: (buckets.get(group) ?? []).sort((a, b) => a.name.localeCompare(b.name)),
  }));
}
