import { api } from './api';

export type MealSlot = 'BREAKFAST' | 'LUNCH' | 'DINNER';

export const MEAL_SLOTS: MealSlot[] = ['BREAKFAST', 'LUNCH', 'DINNER'];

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
