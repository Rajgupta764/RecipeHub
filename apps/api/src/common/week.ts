/** Date-only helpers for meal planning — all math in UTC to stay timezone-stable. */

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export function isDateOnly(value: string): boolean {
  if (!DATE_ONLY.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** Parses `YYYY-MM-DD` into a UTC midnight Date; throws on malformed dates. */
export function parseDateOnly(value: string): Date {
  if (!isDateOnly(value)) throw new Error(`Invalid date-only value: ${value}`);
  const [y, m, d] = value.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

/** Formats a Date as `YYYY-MM-DD` (UTC parts). */
export function formatDateOnly(date: Date): string {
  const y = String(date.getUTCFullYear()).padStart(4, '0');
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

/** Monday of the ISO week containing `date` (Sunday belongs to the previous week). */
export function mondayOf(date: Date): Date {
  const day = date.getUTCDay(); // 0 Sun … 6 Sat
  const diff = day === 0 ? -6 : 1 - day;
  return addDays(date, diff);
}

/** E1 — any date in a week normalizes to that week's Monday. */
export function normalizeWeekStart(value: string): Date {
  return mondayOf(parseDateOnly(value));
}
