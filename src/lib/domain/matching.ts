export interface MatchLead {
  transaction_type: "buy" | "rent";
  property_type: string | null;
  preferred_location: string | null;
  budget_min: number | null;
  budget_max: number | null;
  bedrooms: number | null;
}
export interface MatchProperty {
  id: string;
  transaction_type: "buy" | "rent";
  property_type: string;
  location: string;
  price: number;
  bhk: number | null;
  availability: "available" | "on_hold" | "sold" | "rented";
  archived_at: string | null;
}
export interface PropertyMatch {
  propertyId: string;
  score: number;
  reasons: string[];
}

/** Rule-based matching; archived or non-available properties are never returned. */
export function matchProperties(lead: MatchLead, properties: readonly MatchProperty[]): PropertyMatch[] {
  const out: PropertyMatch[] = [];
  for (const p of properties) {
    if (p.archived_at || p.availability !== "available") continue;
    if (p.transaction_type !== lead.transaction_type) continue;
    const reasons: string[] = [];
    let score = 0;
    if (lead.property_type) {
      if (p.property_type !== lead.property_type) continue;
      score += 25;
      reasons.push(`Property type matches (${p.property_type})`);
    }
    if (lead.preferred_location) {
      if (p.location.trim().toLowerCase() !== lead.preferred_location.trim().toLowerCase()) continue;
      score += 30;
      reasons.push(`Located in ${p.location}`);
    }
    if (lead.budget_max != null && p.price > lead.budget_max) continue;
    if (lead.budget_min != null && p.price < lead.budget_min * 0.8) continue;
    if (lead.budget_max != null || lead.budget_min != null) {
      score += 30;
      reasons.push("Price within stated budget");
    }
    if (lead.bedrooms != null) {
      if (p.bhk !== lead.bedrooms) continue;
      score += 15;
      reasons.push(`${p.bhk} BHK as requested`);
    }
    if (reasons.length === 0) reasons.push("Available and same transaction type; no other preferences to compare");
    out.push({ propertyId: p.id, score, reasons });
  }
  return out.sort((a, b) => b.score - a.score);
}
