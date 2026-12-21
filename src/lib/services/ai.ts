import "server-only";
import { notFound } from "@/lib/api/errors";
import type { Ctx } from "@/lib/auth/context";
import { AiService } from "@/lib/ai/service";
import { createProvider } from "@/lib/ai/providers";
import type { DraftPurpose, LeadContext } from "@/lib/ai/types";
import { daysBetween } from "@/lib/time";
import type { InsightRow, LeadRow } from "@/types/db";
import { logActivity, unwrap } from "./common";

const INTERACTION_TYPES = ["call", "whatsapp", "email", "meeting", "note"];

export async function buildLeadContext(ctx: Ctx, leadId: string): Promise<LeadContext> {
  const lead = unwrap<(LeadRow & { lead_sources: { name: string } | null; agent: { full_name: string } | null }) | null>(
    await ctx.supabase.from("leads").select("*, lead_sources(name), agent:user_profiles!leads_assigned_agent_id_fkey(full_name)").eq("id", leadId).eq("workspace_id", ctx.workspaceId).maybeSingle(),
  );
  if (!lead) throw notFound("Lead");
  const [notes, acts, tasks] = await Promise.all([
    ctx.supabase.from("lead_notes").select("body").eq("lead_id", leadId).order("created_at", { ascending: false }).limit(10),
    ctx.supabase.from("lead_activities").select("type, created_at").eq("lead_id", leadId).order("created_at", { ascending: false }).limit(200),
    ctx.supabase.from("follow_up_tasks").select("due_at").eq("lead_id", leadId).eq("status", "open"),
  ]);
  const activities = unwrap<{ type: string; created_at: string }[]>(acts);
  const open = unwrap<{ due_at: string }[]>(tasks);
  const now = new Date();
  return {
    id: lead.id, customerName: lead.customer_name, transactionType: lead.transaction_type, propertyType: lead.property_type,
    preferredLocation: lead.preferred_location, budgetMin: lead.budget_min == null ? null : Number(lead.budget_min),
    budgetMax: lead.budget_max == null ? null : Number(lead.budget_max), bedrooms: lead.bedrooms, timeline: lead.timeline, status: lead.status,
    source: lead.lead_sources?.name ?? null, createdAt: lead.created_at, lastContactedAt: lead.last_contacted_at,
    notes: unwrap<{ body: string }[]>(notes).map((n) => n.body.slice(0, 500)),
    interactionCount: activities.filter((a) => INTERACTION_TYPES.includes(a.type)).length,
    daysSinceLastActivity: lead.last_activity_at ? daysBetween(lead.last_activity_at, now) : null,
    hasSiteVisit: lead.status === "site_visit_scheduled" || lead.status === "site_visit_completed",
    hasOpenFollowUp: open.length > 0, hasOverdueFollowUp: open.some((t) => Date.parse(t.due_at) < now.getTime()),
    agentName: lead.agent?.full_name ?? null,
  };
}

function service(ctx: Ctx): AiService {
  return new AiService(createProvider(ctx.workspace.ai_provider));
}

export type InsightKind = "classification" | "summary" | "next_action" | "draft_message";

/**
 * Generates a suggestion and stores it in ai_insights (separate from confirmed lead data).
 * Nothing here changes the lead; a person must explicitly apply a classification.
 */
export async function generateInsight(
  ctx: Ctx, leadId: string, kind: InsightKind,
  draft?: { purpose: DraftPurpose; channel: "email" | "whatsapp" },
): Promise<InsightRow & { fallbackReason?: string }> {
  const lead = await buildLeadContext(ctx, leadId);
  const ai = service(ctx);
  let res: { data: unknown; provider: string; model: string; source: "model" | "rules" | "fallback"; fallbackReason?: string };
  let confidence: number | null = null;
  switch (kind) {
    case "classification": {
      const r = await ai.classify(lead);
      res = r;
      confidence = r.data.confidence;
      break;
    }
    case "summary": res = await ai.summarise(lead); break;
    case "next_action": res = await ai.recommendActions(lead); break;
    case "draft_message":
      res = await ai.draftMessage(lead, { purpose: draft?.purpose ?? "follow_up", channel: draft?.channel ?? "whatsapp", agentName: ctx.fullName, businessName: ctx.workspace.name });
      break;
  }
  const row = unwrap<InsightRow>(
    await ctx.supabase.from("ai_insights").insert({
      workspace_id: ctx.workspaceId, lead_id: leadId, kind, provider: res.provider, model: res.model, source: res.source,
      input: { lead, draft: draft ?? null, fallback_reason: res.fallbackReason ?? null }, output: res.data, confidence, created_by: ctx.userId,
    }).select("id, lead_id, kind, provider, model, source, output, confidence, status, created_at").single(),
  );
  return { ...row, fallbackReason: res.fallbackReason };
}

export async function resolveInsight(ctx: Ctx, insightId: string, action: "apply" | "dismiss"): Promise<InsightRow> {
  const insight = unwrap<InsightRow | null>(await ctx.supabase.from("ai_insights").select("id, lead_id, kind, provider, model, source, output, confidence, status, created_at").eq("id", insightId).eq("workspace_id", ctx.workspaceId).maybeSingle());
  if (!insight) throw notFound("Insight");
  if (action === "apply" && insight.kind === "classification") {
    const temperature = (insight.output as { temperature?: string }).temperature;
    if (temperature === "hot" || temperature === "warm" || temperature === "cold") {
      unwrap(await ctx.supabase.from("leads").update({ temperature }).eq("id", insight.lead_id).eq("workspace_id", ctx.workspaceId));
      await logActivity(ctx.supabase, { workspaceId: ctx.workspaceId, leadId: insight.lead_id, actorId: ctx.userId, type: "ai_applied", summary: `AI classification accepted: temperature set to ${temperature}`, metadata: { insight_id: insight.id } });
    }
  }
  return unwrap<InsightRow>(await ctx.supabase.from("ai_insights").update({ status: action === "apply" ? "applied" : "dismissed" }).eq("id", insightId).eq("workspace_id", ctx.workspaceId).select("id, lead_id, kind, provider, model, source, output, confidence, status, created_at").single());
}
