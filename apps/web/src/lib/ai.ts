import { api } from './api';
import type { MatchInfo, RecipeSummary } from './recipes';

export interface KitchenResult {
  recipe: RecipeSummary;
  match: MatchInfo;
  totalTimeMin: number;
  /** Blended pantry score 0–1 (match 0.6 / time 0.25 / rating 0.15). */
  score: number;
}

export interface ParsedPantry {
  ingredients: { name: string; quantity: number | null; unit: string | null }[];
  maxTimeMin: number | null;
  veg: boolean | null;
  note: string | null;
}

export type KitchenMatchMode = 'complete' | 'closest';

export interface KitchenAssistResponse {
  aiAssisted: boolean;
  parsed: ParsedPantry | null;
  matchMode: KitchenMatchMode;
  results: KitchenResult[];
  tip?: string;
}

export interface KitchenAskInput {
  text: string;
  maxTimeMin?: number;
  veg?: boolean;
}

/** POST /ai/kitchen — free-text pantry in, blended-scored picks out (C6). */
export function askKitchen(input: KitchenAskInput): Promise<KitchenAssistResponse> {
  return api.post<KitchenAssistResponse>('/ai/kitchen', input).then((r) => r.data);
}
