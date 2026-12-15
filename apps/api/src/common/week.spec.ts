import { describe, expect, it } from 'vitest';
import { addDays, formatDateOnly, isDateOnly, mondayOf, normalizeWeekStart, parseDateOnly } from './week.js';

describe('week helpers', () => {
  it('parses and formats date-only values round-trip', () => {
    expect(formatDateOnly(parseDateOnly('2026-12-14'))).toBe('2026-12-14');
    expect(formatDateOnly(parseDateOnly('2026-01-01'))).toBe('2026-01-01');
  });

  it('rejects malformed or impossible dates', () => {
    expect(isDateOnly('2026-12-14')).toBe(true);
    expect(isDateOnly('14-12-2026')).toBe(false);
    expect(isDateOnly('2026-02-30')).toBe(false);
    expect(isDateOnly('2026-13-01')).toBe(false);
    expect(() => parseDateOnly('nope')).toThrow();
  });

  it('mondayOf maps every weekday to the same Monday', () => {
    // 2026-12-14 is a Monday; 12-20 is the Sunday of that week.
    for (const day of ['14', '15', '16', '17', '18', '19', '20']) {
      expect(formatDateOnly(mondayOf(parseDateOnly(`2026-12-${day}`)))).toBe('2026-12-14');
    }
    // Sunday rolls back to the previous Monday.
    expect(formatDateOnly(mondayOf(parseDateOnly('2026-12-21')))).toBe('2026-12-21');
    expect(formatDateOnly(mondayOf(parseDateOnly('2026-12-13')))).toBe('2026-12-07');
  });

  it('normalizeWeekStart accepts any day of the week', () => {
    expect(formatDateOnly(normalizeWeekStart('2026-12-16'))).toBe('2026-12-14');
    expect(formatDateOnly(normalizeWeekStart('2026-12-14'))).toBe('2026-12-14');
  });

  it('addDays crosses month and year boundaries', () => {
    expect(formatDateOnly(addDays(parseDateOnly('2026-12-31'), 1))).toBe('2027-01-01');
    expect(formatDateOnly(addDays(parseDateOnly('2026-03-01'), -1))).toBe('2026-02-28');
  });
});
