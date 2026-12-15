/** Bayesian (weighted) rating score — SCHEMA 4.12 / D3 display formula. */
export const MIN_VOTES = 5;
export const GLOBAL_MEAN = 3.5;

/**
 * weighted = (v/(v+m))·R + (m/(v+m))·C
 * where v = ratingCount, R = ratingSum/ratingCount, m = 5, C = 3.5.
 * Recipes with no votes return 0 so they sort last.
 */
export function weightedScore(ratingSum: number, ratingCount: number): number {
  if (ratingCount <= 0) return 0;
  const v = ratingCount;
  const mean = ratingSum / v;
  return (v / (v + MIN_VOTES)) * mean + (MIN_VOTES / (v + MIN_VOTES)) * GLOBAL_MEAN;
}

/** SQL fragment for ORDER BY — same formula as `weightedScore`. */
export const WEIGHTED_SCORE_SQL = `(CASE WHEN r.rating_count > 0 THEN
  (r.rating_count::float / (r.rating_count + ${MIN_VOTES})) * (r.rating_sum::float / r.rating_count)
  + (${MIN_VOTES}.0 / (r.rating_count + ${MIN_VOTES})) * ${GLOBAL_MEAN}
  ELSE 0 END)`;
