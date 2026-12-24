/** Blended pantry score (FEATURES C6) — "what should I cook right now".

 * The ask drives the weights: how much of the recipe you already have first,
 * how fast it cooks second, how well other cooks rated it last (tie-breaker).
 */
export const SCORE_WEIGHTS = { match: 0.6, time: 0.25, rating: 0.15 } as const;

/** Minutes at which the time score bottoms out (anything slower ties). */
export const TIME_CEILING_MIN = 60;

export interface PantryScoreInput {
  /** 0–100 (FEATURES C1 match percent). */
  matchPercent: number;
  /** prep + cook minutes. */
  totalMin: number;
  /** 0–5 average, 0 when unrated. */
  ratingAvg: number;
  ratingCount: number;
}

/** 1 for a 0-minute dish, 0 at TIME_CEILING_MIN and beyond. */
export function timeScore(totalMin: number): number {
  if (!Number.isFinite(totalMin) || totalMin <= 0) return 1;
  return Math.max(0, 1 - Math.min(totalMin, TIME_CEILING_MIN) / TIME_CEILING_MIN);
}

/** 0–1; an unrated recipe scores the neutral 0.5 rather than being penalised. */
export function ratingScore(ratingAvg: number, ratingCount: number): number {
  if (!Number.isFinite(ratingCount) || ratingCount <= 0) return 0.5;
  const avg = Number.isFinite(ratingAvg) ? ratingAvg : 0;
  return Math.min(5, Math.max(0, avg)) / 5;
}

/** 0–1 blended score, rounded to 4 dp so comparisons are stable. */
export function scorePantry(input: PantryScoreInput): number {
  const match = Math.min(100, Math.max(0, input.matchPercent)) / 100;
  const time = timeScore(input.totalMin);
  const rating = ratingScore(input.ratingAvg, input.ratingCount);
  const score =
    SCORE_WEIGHTS.match * match + SCORE_WEIGHTS.time * time + SCORE_WEIGHTS.rating * rating;
  return Math.round(score * 10000) / 10000;
}
