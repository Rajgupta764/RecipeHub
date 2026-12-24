import { describe, expect, it } from 'vitest';
import { ratingScore, scorePantry, timeScore, TIME_CEILING_MIN } from './score.js';

describe('scorePantry (FEATURES C6)', () => {
  it('weights match first, time second, rating last', () => {
    // 100% match, 0 min, perfect rating → 0.6 + 0.25 + 0.15 = 1
    expect(scorePantry({ matchPercent: 100, totalMin: 0, ratingAvg: 5, ratingCount: 10 })).toBe(1);
    // 100% match, 0 min, unrated → 0.6 + 0.25 + 0.15*0.5 = 0.925
    expect(scorePantry({ matchPercent: 100, totalMin: 0, ratingAvg: 0, ratingCount: 0 })).toBe(0.925);
    // 0% match can never beat a full match, whatever its time or rating
    const zeroMatch = scorePantry({ matchPercent: 0, totalMin: 0, ratingAvg: 5, ratingCount: 99 });
    const fullMatch = scorePantry({ matchPercent: 100, totalMin: 60, ratingAvg: 0, ratingCount: 0 });
    expect(zeroMatch).toBeLessThan(fullMatch);
  });

  it('prefers the faster of two equally matched recipes', () => {
    const base = { matchPercent: 80, ratingAvg: 4, ratingCount: 5 };
    const fast = scorePantry({ ...base, totalMin: 15 });
    const slow = scorePantry({ ...base, totalMin: 55 });
    expect(fast).toBeGreaterThan(slow);
  });

  it('prefers the better rated of two equally matched, equally fast recipes', () => {
    const base = { matchPercent: 80, totalMin: 30 };
    const loved = scorePantry({ ...base, ratingAvg: 4.8, ratingCount: 40 });
    const mixed = scorePantry({ ...base, ratingAvg: 2.5, ratingCount: 40 });
    expect(loved).toBeGreaterThan(mixed);
  });

  it('clamps out-of-range inputs', () => {
    const clamped = scorePantry({ matchPercent: 150, totalMin: -5, ratingAvg: 9, ratingCount: 3 });
    expect(clamped).toBeGreaterThan(0);
    expect(clamped).toBeLessThanOrEqual(1);
  });

  it('rounds to 4 dp so comparisons stay stable', () => {
    const score = scorePantry({ matchPercent: 33, totalMin: 17, ratingAvg: 4.1, ratingCount: 7 });
    expect(score).toBe(Math.round(score * 10000) / 10000);
  });
});

describe('timeScore', () => {
  it('is 1 for a zero-minute dish and 0 at the ceiling', () => {
    expect(timeScore(0)).toBe(1);
    expect(timeScore(TIME_CEILING_MIN)).toBe(0);
    expect(timeScore(120)).toBe(0);
  });

  it('halves at 30 minutes with a 60-minute ceiling', () => {
    expect(timeScore(30)).toBeCloseTo(0.5, 5);
  });
});

describe('ratingScore', () => {
  it('treats an unrated recipe as neutral, not zero', () => {
    expect(ratingScore(0, 0)).toBe(0.5);
  });

  it('maps the 0–5 average onto 0–1', () => {
    expect(ratingScore(5, 10)).toBe(1);
    expect(ratingScore(0, 10)).toBe(0);
    expect(ratingScore(3, 10)).toBeCloseTo(0.6, 5);
  });

  it('clamps a broken average instead of exploding', () => {
    expect(ratingScore(42, 1)).toBe(1);
    expect(ratingScore(-3, 1)).toBe(0);
  });
});
