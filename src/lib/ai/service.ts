import type { ZodType, ZodTypeDef } from "zod";
import { ruleActions, ruleClassification, ruleDraft, ruleSummary } from "./heuristics";
import { MockProvider } from "./providers";
import {
  actionSchema,
  classificationSchema,
  draftSchema,
  summarySchema,
  type AiProvider,
  type AiResult,
  type AiTask,
  type Classification,
  type DraftPurpose,
  type LeadContext,
} from "./types";

const SYSTEM = `You assist real estate sales agents in India.
Use ONLY the JSON lead data provided. Never invent prices, availability, amenities, locations, dates or customer commitments.
If information is missing, say it is missing. Your output is a suggestion for a human to review; you cannot change records.
Respond with a single JSON object and nothing else.`;

const SCHEMA_HINT: Record<AiTask["kind"], string> = {
  classification:
    '{"temperature":"hot|warm|cold","confidence":0-1,"explanation":string,"evidence":string[],"recommended_action":string,"missing_information":string[]}',
  summary: '{"summary":string}',
  next_action: '{"actions":string[] (1-5 short imperative sentences)}',
  draft_message: '{"subject":string (email only),"body":string}',
};

function buildUserPrompt(task: AiTask): string {
  const extra = task.kind === "draft_message" ? `\nPurpose: ${task.purpose}\nChannel: ${task.channel}\nSign off as: ${task.agentName}, ${task.businessName}` : "";
  return `Task: ${task.kind}\nReturn JSON shaped like ${SCHEMA_HINT[task.kind]}${extra}\n\nLead data:\n${JSON.stringify(task.lead)}`;
}

function parseJson<T>(raw: string, schema: ZodType<T, ZodTypeDef, unknown>): T {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
  return schema.parse(JSON.parse(cleaned));
}

/**
 * Runs a task against the provider; on transport error or schema-invalid output, falls back to the
 * deterministic rule engine and says so. AI output is untrusted: it is always schema-validated.
 */
async function run<T>(provider: AiProvider, task: AiTask, schema: ZodType<T, ZodTypeDef, unknown>, fallback: () => T): Promise<AiResult<T>> {
  const isMock = provider instanceof MockProvider;
  try {
    const raw = await provider.generate({ task, system: SYSTEM, user: buildUserPrompt(task) });
    return { data: parseJson(raw, schema), provider: provider.name, model: provider.model, source: isMock ? "rules" : "model" };
  } catch (err) {
    return {
      data: fallback(),
      provider: provider.name,
      model: provider.model,
      source: "fallback",
      fallbackReason: err instanceof Error ? err.message.slice(0, 200) : "unknown error",
    };
  }
}

export class AiService {
  constructor(private readonly provider: AiProvider) {}

  classify(lead: LeadContext): Promise<AiResult<Classification>> {
    return run(this.provider, { kind: "classification", lead }, classificationSchema, () => ruleClassification(lead));
  }
  summarise(lead: LeadContext): Promise<AiResult<{ summary: string }>> {
    return run(this.provider, { kind: "summary", lead }, summarySchema, () => ({ summary: ruleSummary(lead) }));
  }
  recommendActions(lead: LeadContext): Promise<AiResult<{ actions: string[] }>> {
    return run(this.provider, { kind: "next_action", lead }, actionSchema, () => ({ actions: ruleActions(lead) }));
  }
  draftMessage(
    lead: LeadContext,
    opts: { purpose: DraftPurpose; channel: "email" | "whatsapp"; agentName: string; businessName: string },
  ): Promise<AiResult<{ subject?: string; body: string }>> {
    return run(this.provider, { kind: "draft_message", lead, ...opts }, draftSchema, () =>
      ruleDraft(lead, opts.purpose, opts.channel, opts.agentName, opts.businessName),
    );
  }
}
