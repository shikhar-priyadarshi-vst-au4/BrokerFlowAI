import type { Temperature, Timeline } from "./constants";

/** Transparent, adjustable lead scoring. Weights sum to 100 by default. */
export interface ScoringWeights {
  intent: number;
  timeline: number;
  budgetClarity: number;
  engagement: number;
  followUp: number;
}
export interface ScoringThresholds {
  hot: number;
  warm: number;
}

export const DEFAULT_WEIGHTS: ScoringWeights = { intent: 25, timeline: 25, budgetClarity: 20, engagement: 20, followUp: 10 };
export const DEFAULT_THRESHOLDS: ScoringThresholds = { hot: 70, warm: 40 };

export interface ScoringInput {
  hasLocation: boolean;
  hasPropertyType: boolean;
  hasBedrooms: boolean;
  timeline: Timeline;
  budgetMin: number | null;
  budgetMax: number | null;
  /** Number of logged interactions (calls, messages, notes, visits). */
  interactionCount: number;
  /** Days since last activity; null when none. */
  daysSinceLastActivity: number | null;
  hasSiteVisit: boolean;
  hasOpenFollowUp: boolean;
  hasOverdueFollowUp: boolean;
}

export interface ScoreFactor {
  key: keyof ScoringWeights;
  label: string;
  points: number;
  max: number;
  evidence: string;
}

export interface ScoreResult {
  score: number;
  temperature: Temperature;
  factors: ScoreFactor[];
  missingInformation: string[];
}

const TIMELINE_FRACTION: Record<Timeline, number> = {
  immediate: 1,
  within_1_month: 0.9,
  within_3_months: 0.65,
  within_6_months: 0.35,
  later: 0.1,
  unknown: 0,
};

export function scoreLead(
  input: ScoringInput,
  weights: ScoringWeights = DEFAULT_WEIGHTS,
  thresholds: ScoringThresholds = DEFAULT_THRESHOLDS,
): ScoreResult {
  const missing: string[] = [];
  const factors: ScoreFactor[] = [];

  const intentParts = [input.hasLocation, input.hasPropertyType, input.hasBedrooms, input.hasSiteVisit];
  const intentFraction = intentParts.filter(Boolean).length / intentParts.length;
  if (!input.hasLocation) missing.push("preferred location");
  if (!input.hasPropertyType) missing.push("property type");
  factors.push({
    key: "intent",
    label: "Stated intent",
    max: weights.intent,
    points: round(weights.intent * intentFraction),
    evidence: `${intentParts.filter(Boolean).length} of 4 intent signals present (location, type, BHK, site visit)`,
  });

  if (input.timeline === "unknown") missing.push("purchase/rental timeline");
  factors.push({
    key: "timeline",
    label: "Timeline",
    max: weights.timeline,
    points: round(weights.timeline * TIMELINE_FRACTION[input.timeline]),
    evidence: `Timeline: ${input.timeline.replaceAll("_", " ")}`,
  });

  let budgetFraction = 0;
  let budgetEvidence = "No budget recorded";
  if (input.budgetMin != null && input.budgetMax != null) {
    const spread = input.budgetMax > 0 ? (input.budgetMax - input.budgetMin) / input.budgetMax : 1;
    budgetFraction = spread <= 0.35 ? 1 : 0.75;
    budgetEvidence = spread <= 0.35 ? "Tight budget range" : "Wide budget range";
  } else if (input.budgetMin != null || input.budgetMax != null) {
    budgetFraction = 0.5;
    budgetEvidence = "Only one budget bound recorded";
  }
  if (budgetFraction === 0) missing.push("budget");
  factors.push({ key: "budgetClarity", label: "Budget clarity", max: weights.budgetClarity, points: round(weights.budgetClarity * budgetFraction), evidence: budgetEvidence });

  const engagementFraction = Math.min(input.interactionCount, 5) / 5;
  const recency =
    input.daysSinceLastActivity == null ? 0 : input.daysSinceLastActivity <= 3 ? 1 : input.daysSinceLastActivity <= 14 ? 0.5 : 0;
  factors.push({
    key: "engagement",
    label: "Engagement",
    max: weights.engagement,
    points: round(weights.engagement * (engagementFraction * 0.6 + recency * 0.4)),
    evidence: `${input.interactionCount} interaction(s); ${
      input.daysSinceLastActivity == null ? "no activity yet" : `last activity ${input.daysSinceLastActivity} day(s) ago`
    }`,
  });

  const followFraction = input.hasOverdueFollowUp ? 0 : input.hasOpenFollowUp ? 1 : 0.4;
  factors.push({
    key: "followUp",
    label: "Follow-up hygiene",
    max: weights.followUp,
    points: round(weights.followUp * followFraction),
    evidence: input.hasOverdueFollowUp ? "A follow-up is overdue" : input.hasOpenFollowUp ? "Follow-up scheduled" : "No follow-up scheduled",
  });

  const total = Math.max(0, Math.min(100, Math.round(factors.reduce((s, f) => s + f.points, 0))));
  const temperature: Temperature = total >= thresholds.hot ? "hot" : total >= thresholds.warm ? "warm" : "cold";
  return { score: total, temperature, factors, missingInformation: missing };
}

function round(n: number): number {
  return Math.round(n * 10) / 10;
}
