export const LCP_GOOD_MS = 2500;
export const LCP_POOR_MS = 4000;
export const INP_GOOD_MS = 200;
export const INP_POOR_MS = 500;
export const CLS_GOOD = 0.1;
export const CLS_POOR = 0.25;
export const LAB_SCORE_GOOD = 90;
export const LAB_SCORE_NI = 50;

export type Rating = "good" | "ni" | "poor";

export function rateLowerIsBetter(value: number, good: number, poor: number): Rating {
  if (value <= good) return "good";
  if (value >= poor) return "poor";
  return "ni";
}

/** Lighthouse Performance category. */
export function rateLabScore(score: number): Rating {
  if (score >= LAB_SCORE_GOOD) return "good";
  if (score >= LAB_SCORE_NI) return "ni";
  return "poor";
}
