import "server-only";
import type { Ctx } from "@/lib/auth/context";
import { LEAD_STATUSES, type LeadStatus } from "@/lib/domain/constants";
import { dayBounds } from "@/lib/time";
import type { TaskRow } from "@/types/db";
import { unwrap } from "./common";

export type RangeKey = "today" | "7d" | "30d" | "custom";
export interface DashboardFilters {
  range: RangeKey;
  from?: string;
  to?: string;
  agent?: string;
  source?: string;
}

export interface DashboardData {
  kpis: Record<"total_leads" | "new_today" | "uncontacted" | "high_priority" | "followups_due_today" | "overdue_followups" | "site_visits_scheduled" | "converted" | "lost", number>;
  funnel: { status: LeadStatus; count: number }[];
  overTime: { date: string; count: number }[];
  bySource: { source: string; count: number }[];
  byAgent: { agent_id: string; name: string; assigned: number; won: number; overdue: number }[];
  automation: Record<string, number>;
  conversionRate: number | null;
  dueToday: TaskRow[];
  recent: { id: string; lead_id: string; summary: string; created_at: string; type: string; leads: { customer_name: string } | null }[];
  range: { from: string; to: string };
}

export function resolveRange(f: DashboardFilters, tz: string, now = new Date()): { from: Date; to: Date } {
  const today = dayBounds(now, tz);
  if (f.range === "today") return { from: today.start, to: today.end };
  if (f.range === "custom" && f.from && f.to) {
    return { from: dayBounds(new Date(`${f.from}T12:00:00Z`), tz).start, to: dayBounds(new Date(`${f.to}T12:00:00Z`), tz).end };
  }
  const days = f.range === "7d" ? 7 : 30;
  return { from: new Date(today.end.getTime() - days * 86_400_000), to: today.end };
}

export async function getDashboard(ctx: Ctx, f: DashboardFilters): Promise<DashboardData> {
  const { from, to } = resolveRange(f, ctx.workspace.timezone);
  const stats = unwrap<{
    kpis: DashboardData["kpis"];
    funnel: Record<string, number>;
    over_time: { date: string; count: number }[];
    by_source: { source: string; count: number }[];
    by_agent: DashboardData["byAgent"];
    automation: Record<string, number>;
  }>(
    await ctx.supabase.rpc("dashboard_stats", {
      p_workspace: ctx.workspaceId, p_from: from.toISOString(), p_to: to.toISOString(),
      p_agent: f.agent && f.agent !== "all" ? f.agent : null, p_source: f.source && f.source !== "all" ? f.source : null,
    }),
  );
  const { start, end } = dayBounds(new Date(), ctx.workspace.timezone);
  let dueQ = ctx.supabase.from("follow_up_tasks").select("*, leads(customer_name, mobile)").eq("workspace_id", ctx.workspaceId).eq("status", "open").lt("due_at", end.toISOString()).order("due_at").limit(8);
  if (ctx.role === "agent") dueQ = dueQ.eq("assigned_to", ctx.userId);
  void start;
  const [due, recent] = await Promise.all([
    dueQ,
    ctx.supabase.from("lead_activities").select("id, lead_id, summary, created_at, type, leads(customer_name)").eq("workspace_id", ctx.workspaceId).order("created_at", { ascending: false }).limit(10),
  ]);
  const k = stats.kpis;
  return {
    kpis: k,
    funnel: LEAD_STATUSES.map((s) => ({ status: s, count: Number(stats.funnel[s] ?? 0) })),
    overTime: stats.over_time,
    bySource: stats.by_source,
    byAgent: stats.by_agent,
    automation: stats.automation,
    conversionRate: k.total_leads > 0 ? Math.round((k.converted / k.total_leads) * 1000) / 10 : null,
    dueToday: unwrap<TaskRow[]>(due),
    recent: unwrap<DashboardData["recent"]>(recent),
    range: { from: from.toISOString(), to: to.toISOString() },
  };
}
