import { DEFAULT_THRESHOLDS, DEFAULT_WEIGHTS, scoreLead, type ScoreResult } from "@/lib/domain/scoring";
import type { TIMELINES } from "@/lib/domain/constants";
import type { Classification, DraftPurpose, LeadContext } from "./types";

type TimelineValue = (typeof TIMELINES)[number];

export function scoreContext(lead: LeadContext): ScoreResult {
  return scoreLead(
    {
      hasLocation: !!lead.preferredLocation,
      hasPropertyType: !!lead.propertyType,
      hasBedrooms: lead.bedrooms != null,
      timeline: lead.timeline as TimelineValue,
      budgetMin: lead.budgetMin,
      budgetMax: lead.budgetMax,
      interactionCount: lead.interactionCount,
      daysSinceLastActivity: lead.daysSinceLastActivity,
      hasSiteVisit: lead.hasSiteVisit,
      hasOpenFollowUp: lead.hasOpenFollowUp,
      hasOverdueFollowUp: lead.hasOverdueFollowUp,
    },
    DEFAULT_WEIGHTS,
    DEFAULT_THRESHOLDS,
  );
}

/** Indian-style lakh/crore formatting. */
export function formatInr(amount: number): string {
  if (amount >= 10_000_000) return `₹${trim(amount / 10_000_000)} crore`;
  if (amount >= 100_000) return `₹${trim(amount / 100_000)} lakh`;
  return `₹${amount.toLocaleString("en-IN")}`;
}
const trim = (n: number) => String(Math.round(n * 100) / 100);

export function describeBudget(lead: Pick<LeadContext, "budgetMin" | "budgetMax">): string | null {
  const { budgetMin: lo, budgetMax: hi } = lead;
  if (lo != null && hi != null) return `${formatInr(lo)}–${formatInr(hi)}`;
  if (hi != null) return `up to ${formatInr(hi)}`;
  if (lo != null) return `from ${formatInr(lo)}`;
  return null;
}

const TIMELINE_TEXT: Record<string, string> = {
  immediate: "wants to finalise immediately",
  within_1_month: "wants to finalise within a month",
  within_3_months: "wants to finalise within three months",
  within_6_months: "wants to finalise within six months",
  later: "has no near-term deadline",
};

export function ruleClassification(lead: LeadContext): Classification {
  const r = scoreContext(lead);
  const known = 5 - Math.min(5, r.missingInformation.length);
  return {
    temperature: r.temperature,
    // Confidence reflects how much information was available, not a prediction of conversion.
    confidence: Math.round((0.35 + 0.12 * known) * 100) / 100,
    explanation: `Rule-based score ${r.score}/100 → ${r.temperature}. ${
      r.missingInformation.length ? `Missing: ${r.missingInformation.join(", ")}.` : "All key details recorded."
    } This is a prioritisation aid, not a prediction that the lead will convert.`,
    evidence: r.factors.map((f) => `${f.label}: ${f.points}/${f.max} (${f.evidence})`),
    recommended_action: ruleActions(lead)[0] ?? "Review the lead",
    missing_information: r.missingInformation,
  };
}

export function ruleSummary(lead: LeadContext): string {
  const budget = describeBudget(lead);
  const bhk = lead.bedrooms != null ? `${lead.bedrooms} BHK ` : "";
  const type = lead.propertyType ? lead.propertyType.replaceAll("_", " ") : "property";
  const verb = lead.transactionType === "rent" ? "rent" : "buy";
  const parts = [
    `${lead.customerName} is looking to ${verb} a ${bhk}${type}${lead.preferredLocation ? ` in ${lead.preferredLocation}` : ""}${budget ? ` with a budget of ${budget}` : " (budget not recorded)"}.`,
    TIMELINE_TEXT[lead.timeline] ? `They ${TIMELINE_TEXT[lead.timeline]}.` : "Their timeline is not recorded.",
    lead.hasSiteVisit ? "A site visit has been arranged." : "A site visit has not yet been scheduled.",
    lead.lastContactedAt ? "" : "The customer has not been contacted yet.",
  ];
  return parts.filter(Boolean).join(" ");
}

export function ruleActions(lead: LeadContext): string[] {
  const actions: string[] = [];
  if (!lead.lastContactedAt) actions.push("Call the customer today to make first contact");
  if (lead.hasOverdueFollowUp) actions.push("Complete the overdue follow-up task");
  if (lead.budgetMin == null && lead.budgetMax == null) actions.push("Confirm the customer's budget");
  if (!lead.preferredLocation) actions.push("Ask which locations they prefer");
  if (lead.lastContactedAt && !lead.hasSiteVisit && lead.status !== "won" && lead.status !== "lost") {
    actions.push("Share matching properties and propose a site visit");
  }
  if (!lead.hasOpenFollowUp && lead.status !== "won" && lead.status !== "lost") actions.push("Schedule the next follow-up");
  if (actions.length === 0) actions.push("Keep the follow-up cadence and log the next interaction");
  return actions.slice(0, 5);
}

const OPENERS: Record<DraftPurpose, string> = {
  first_response: "Thank you for your enquiry",
  follow_up: "Following up on our recent conversation",
  property_recommendation: "I wanted to share a few options that may suit your requirements",
  site_visit_confirmation: "This is to confirm your upcoming site visit",
  site_visit_reminder: "A quick reminder about your upcoming site visit",
  post_visit_follow_up: "Thank you for visiting the property",
  re_engagement: "It has been a little while since we last spoke",
};

/** Template draft. Never mentions prices, availability or amenities because none are supplied. */
export function ruleDraft(
  lead: LeadContext,
  purpose: DraftPurpose,
  channel: "email" | "whatsapp",
  agentName: string,
  businessName: string,
): { subject?: string; body: string } {
  const need = [
    lead.bedrooms != null ? `${lead.bedrooms} BHK` : null,
    lead.propertyType?.replaceAll("_", " ") ?? null,
    lead.preferredLocation ? `in ${lead.preferredLocation}` : null,
  ]
    .filter(Boolean)
    .join(" ");
  const ask =
    purpose === "first_response" || purpose === "re_engagement"
      ? "Could you share a convenient time for a short call so I can understand your requirements better?"
      : purpose === "site_visit_confirmation" || purpose === "site_visit_reminder"
        ? "Please let me know if you need to reschedule."
        : "Please let me know a good time to speak.";
  const body = `Hello ${lead.customerName.split(" ")[0]}, ${OPENERS[purpose]}${need ? ` regarding your search for ${need}` : ""}. ${ask}\n\nRegards,\n${agentName}\n${businessName}`;
  return channel === "email"
    ? { subject: `${businessName}: ${purpose.replaceAll("_", " ")}`, body }
    : { body: body.replace(/\n\nRegards,\n/, "\n— ").replace(/\n/g, " ").trim() };
}
