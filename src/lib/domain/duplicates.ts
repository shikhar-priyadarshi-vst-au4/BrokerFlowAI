export interface DuplicateCandidate {
  phone_normalized: string | null;
  alt_phone_normalized?: string | null;
  email_normalized: string | null;
}

export interface ExistingLeadKey extends DuplicateCandidate {
  id: string;
  customer_name: string;
  archived_at?: string | null;
}

export type DuplicateReason = "mobile" | "alternate_mobile" | "email";
export interface DuplicateMatch {
  lead: ExistingLeadKey;
  reasons: DuplicateReason[];
}

/** Finds existing, non-archived leads sharing a normalised mobile/alternate number or email. */
export function findDuplicates(candidate: DuplicateCandidate, existing: readonly ExistingLeadKey[]): DuplicateMatch[] {
  const phones = new Set([candidate.phone_normalized, candidate.alt_phone_normalized].filter((p): p is string => !!p));
  const matches: DuplicateMatch[] = [];
  for (const lead of existing) {
    if (lead.archived_at) continue;
    const reasons: DuplicateReason[] = [];
    if (lead.phone_normalized && phones.has(lead.phone_normalized)) reasons.push("mobile");
    if (lead.alt_phone_normalized && phones.has(lead.alt_phone_normalized)) reasons.push("alternate_mobile");
    if (candidate.email_normalized && lead.email_normalized === candidate.email_normalized) reasons.push("email");
    if (reasons.length > 0) matches.push({ lead, reasons });
  }
  return matches;
}
