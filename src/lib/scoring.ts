/**
 * DEPRECATED (Phase 8 / V1 product decision).
 * Lead scoring, hot/warm/cold labels, and buyer-intent probability are removed from Version 1.
 * This module remains only so accidental imports fail loudly in development rather than silently scoring.
 * Historical `leads.score*` columns are retained unused for possible V2 buyer-intelligence (separate legal review).
 */

export type ScoreLabel = "hot" | "warm" | "cold";

export interface ScoringRule {
  rule_key: string;
  label: string;
  points: number;
  enabled: boolean;
}

/** @deprecated Empty — scoring rules are not used in V1. */
export const DEFAULT_SCORING_RULES: ScoringRule[] = [];

/** @deprecated Always returns cold/0 — do not call for product logic. */
export function scoreLabelFromPoints(score: number): ScoreLabel {
  void score;
  return "cold";
}

/** @deprecated No-op stub. Prefer operational lead statuses from `@/lib/crm/lead-statuses`. */
export function computeLeadScore(input: unknown): {
  score: number;
  score_label: ScoreLabel;
  score_explanation: string;
} {
  void input;
  return {
    score: 0,
    score_label: "cold",
    score_explanation: "Lead scoring disabled in Version 1",
  };
}
