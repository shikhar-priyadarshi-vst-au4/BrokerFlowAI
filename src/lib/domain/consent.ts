import type { ConsentState } from "./constants";

export type Channel = "email" | "whatsapp";

export interface ConsentCheckInput {
  channel: Channel;
  consent: ConsentState;
  optedOut: boolean;
  workspaceChannelEnabled: boolean;
  humanApproved: boolean;
  requireReview: boolean;
}

export type ConsentDecision = { allowed: true } | { allowed: false; reason: string };

/** Single gate every outbound message must pass. Defaults are deny. */
export function canSendMessage(input: ConsentCheckInput): ConsentDecision {
  if (!input.workspaceChannelEnabled) return { allowed: false, reason: `${input.channel} is not enabled for this workspace` };
  if (input.optedOut) return { allowed: false, reason: "Customer has opted out of communication" };
  if (input.consent !== "granted") return { allowed: false, reason: `No ${input.channel} consent on record` };
  if (input.requireReview && !input.humanApproved) return { allowed: false, reason: "Message has not been approved by a person" };
  return { allowed: true };
}
