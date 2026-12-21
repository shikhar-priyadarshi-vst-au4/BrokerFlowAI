import { z } from "zod";
import type { Temperature } from "@/lib/domain/constants";

/** Everything the AI is allowed to know about a lead. Nothing outside this object may be used. */
export interface LeadContext {
  id: string;
  customerName: string;
  transactionType: "buy" | "rent";
  propertyType: string | null;
  preferredLocation: string | null;
  budgetMin: number | null;
  budgetMax: number | null;
  bedrooms: number | null;
  timeline: string;
  status: string;
  source: string | null;
  createdAt: string;
  lastContactedAt: string | null;
  notes: string[];
  interactionCount: number;
  daysSinceLastActivity: number | null;
  hasSiteVisit: boolean;
  hasOpenFollowUp: boolean;
  hasOverdueFollowUp: boolean;
  agentName: string | null;
}

export const classificationSchema = z.object({
  temperature: z.enum(["hot", "warm", "cold"]),
  confidence: z.number().min(0).max(1),
  explanation: z.string().min(1).max(1200),
  evidence: z.array(z.string()).max(12),
  recommended_action: z.string().min(1).max(400),
  missing_information: z.array(z.string()).max(12).default([]),
});
export type Classification = z.infer<typeof classificationSchema>;

export const summarySchema = z.object({ summary: z.string().min(1).max(1500) });
export const actionSchema = z.object({ actions: z.array(z.string().min(1).max(300)).min(1).max(5) });

export const DRAFT_PURPOSES = [
  "first_response",
  "follow_up",
  "property_recommendation",
  "site_visit_confirmation",
  "site_visit_reminder",
  "post_visit_follow_up",
  "re_engagement",
] as const;
export type DraftPurpose = (typeof DRAFT_PURPOSES)[number];
export const draftSchema = z.object({ subject: z.string().max(200).optional(), body: z.string().min(1).max(2000) });

export type AiTask =
  | { kind: "classification"; lead: LeadContext }
  | { kind: "summary"; lead: LeadContext }
  | { kind: "next_action"; lead: LeadContext }
  | { kind: "draft_message"; lead: LeadContext; purpose: DraftPurpose; channel: "email" | "whatsapp"; agentName: string; businessName: string };

export interface ProviderRequest {
  task: AiTask;
  system: string;
  user: string;
}

export interface AiProvider {
  readonly name: string;
  readonly model: string;
  /** Returns raw text (JSON). Throws on transport errors. */
  generate(request: ProviderRequest): Promise<string>;
}

export type InsightSource = "model" | "rules" | "fallback";
export interface AiResult<T> {
  data: T;
  provider: string;
  model: string;
  source: InsightSource;
  /** Present when the configured provider failed and rules were used instead. */
  fallbackReason?: string;
}

export type { Temperature };
