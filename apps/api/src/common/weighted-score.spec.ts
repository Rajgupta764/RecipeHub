import { describe, expect, it } from 'vitest';
import { GLOBAL_MEAN, MIN_VOTES, weightedScore, WEIGHTED_SCORE_SQL } from './weighted-score.js';

describe('weightedScore (Bayesian, SCHEMA 4.12)', () => {
  it('returns 0 for no votes so unrated recipes sort last', () => {
    expect(weightedScore(0, 0)).toBe(0);
    expect(weightedScore(50, 0)).toBe(0);
  });

  it('matches the formula for a small sample (m=5, C=3.5)', () => {
    // v=5, R=4.0 → (5/10)·4 + (5/10)·3.5 = 3.75
    expect(weightedScore(20, 5)).toBeCloseTo(3.75, 10);
  });

  it('pulls a single 5★ vote toward the global mean', () => {
    // v=1, R=5 → (1/6)·5 + (5/6)·3.5 = 3.75
    expect(weightedScore(5, 1)).toBeCloseTo(3.75, 10);
  });

  it('approaches the raw average as votes grow', () => {
    // v=100, R=4.6 → (100/105)·4.6 + (5/105)·3.5 ≈ 4.548
    const score = weightedScore(460, 100);
    expect(score).toBeCloseTo(4.547619, 5);
    expect(score).toBeLessThan(4.6);
    expect(score).toBeGreaterThan(4.5);
  });

  it('exposes the constants the formula uses', () => {
    expect(MIN_VOTES).toBe(5);
    expect(GLOBAL_MEAN).toBe(3.5);
    expect(WEIGHTED_SCORE_SQL).toContain('r.rating_count + 5');
    expect(WEIGHTED_SCORE_SQL).toContain('3.5');
  });
});
