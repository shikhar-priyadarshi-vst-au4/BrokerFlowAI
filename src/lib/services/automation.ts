import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiError, notFound } from "@/lib/api/errors";
import { dueNotificationKey, isUncontactedEligible, uncontactedTaskKey, type UncontactedCandidate } from "@/lib/domain/automation";
import { CLOSED_STATUSES } from "@/lib/domain/constants";
import { serverEnv } from "@/lib/env";
import { signPayload } from "@/lib/security/signature";
import { logActivity, notify, unwrap } from "./common";

export interface AutomationScope {
  db: SupabaseClient;
  workspace: { id: string; uncontacted_after_hours: number; escalate_to_manager: boolean };
  actorId: string | null;
}

export type RunTrigger = "manual" | "schedule" | "event" | "n8n";
export interface RunOutcome {
  runId: string;
  status: "success" | "failed" | "skipped";
  result: Record<string, unknown>;
  error?: string;
}

export const SCHEDULED_WORKFLOWS = ["lead_not_contacted", "follow_up_due"] as const;
type Handler = (scope: AutomationScope, now: Date) => Promise<Record<string, number>>;

async function managerIds(scope: AutomationScope): Promise<string[]> {
  const rows = unwrap<{ user_id: string }[]>(await scope.db.from("workspace_members").select("user_id").eq("workspace_id", scope.workspace.id).eq("status", "active").in("role", ["owner", "manager"]));
  return rows.map((r) => r.user_id);
}

/** Flags never-contacted leads and creates exactly one open follow-up per lead (unique index enforces it). */
const leadNotContacted: Handler = async (scope, now) => {
  const { db, workspace } = scope;
  const cutoff = new Date(now.getTime() - workspace.uncontacted_after_hours * 3_600_000).toISOString();
  const leads = unwrap<(UncontactedCandidate & { customer_name: string })[]>(
    await db.from("leads").select("id, customer_name, status, created_at, last_contacted_at, assigned_agent_id, archived_at").eq("workspace_id", workspace.id).is("archived_at", null).is("last_contacted_at", null).lte("created_at", cutoff).not("status", "in", `(${CLOSED_STATUSES.join(",")})`).limit(500),
  );
  const eligible = leads.filter((l) => isUncontactedEligible(l, now, workspace.uncontacted_after_hours));
  const openKeys = new Set(
    unwrap<{ automation_key: string }[]>(await db.from("follow_up_tasks").select("automation_key").eq("workspace_id", workspace.id).eq("status", "open").like("automation_key", "lead_not_contacted:%")).map((t) => t.automation_key),
  );
  const managers = await managerIds(scope);
  const out = { eligible: eligible.length, tasks_created: 0, tasks_already_open: 0, notifications: 0, escalations: 0 };

  for (const lead of eligible) {
    const key = uncontactedTaskKey(lead.id);
    if (openKeys.has(key)) {
      out.tasks_already_open++;
    } else {
      const { error } = await db.from("follow_up_tasks").insert({
        workspace_id: workspace.id, lead_id: lead.id, assigned_to: lead.assigned_agent_id ?? managers[0] ?? null,
        title: `Contact new lead: ${lead.customer_name}`, description: `Not contacted within ${workspace.uncontacted_after_hours} hours of arriving.`,
        due_at: new Date(now.getTime() + 3_600_000).toISOString(), priority: "high", task_type: "initial_call", automation_key: key, created_by: scope.actorId,
      });
      if (error && error.code !== "23505") throw error;
      if (error) out.tasks_already_open++;
      else {
        out.tasks_created++;
        await logActivity(db, { workspaceId: workspace.id, leadId: lead.id, actorId: scope.actorId, type: "automation", summary: `Flagged as not contacted after ${workspace.uncontacted_after_hours}h; follow-up task created` });
      }
    }
    await db.from("leads").update({ flagged_uncontacted_at: now.toISOString() }).eq("id", lead.id).eq("workspace_id", workspace.id).is("flagged_uncontacted_at", null);
    if (lead.assigned_agent_id && (await notify(db, { workspaceId: workspace.id, userId: lead.assigned_agent_id, type: "follow_up_overdue", title: `Contact ${lead.customer_name}`, body: "This lead has not been contacted yet.", link: `/leads/${lead.id}`, dedupeKey: `lead_not_contacted:${lead.id}:agent` }))) out.notifications++;
    const ageHours = (now.getTime() - Date.parse(lead.created_at)) / 3_600_000;
    if (workspace.escalate_to_manager && ageHours >= workspace.uncontacted_after_hours * 2) {
      for (const m of managers) {
        if (await notify(db, { workspaceId: workspace.id, userId: m, type: "follow_up_overdue", title: `Escalation: ${lead.customer_name} still not contacted`, link: `/leads/${lead.id}`, dedupeKey: `lead_not_contacted:${lead.id}:mgr:${m}` })) out.escalations++;
      }
    }
  }
  return out;
};

const followUpDue: Handler = async ({ db, workspace }, now) => {
  const tasks = unwrap<{ id: string; title: string; lead_id: string; assigned_to: string | null; leads: { customer_name: string } | null }[]>(
    await db.from("follow_up_tasks").select("id, title, lead_id, assigned_to, leads(customer_name)").eq("workspace_id", workspace.id).eq("status", "open").lte("due_at", now.toISOString()).is("due_notified_at", null).limit(500),
  );
  let notified = 0;
  for (const t of tasks) {
    if (t.assigned_to && (await notify(db, { workspaceId: workspace.id, userId: t.assigned_to, type: "follow_up_due", title: `Follow-up due: ${t.title}`, body: t.leads?.customer_name, link: `/leads/${t.lead_id}`, dedupeKey: dueNotificationKey(t.id) }))) notified++;
    unwrap(await db.from("follow_up_tasks").update({ due_notified_at: now.toISOString() }).eq("id", t.id).eq("workspace_id", workspace.id));
  }
  return { due: tasks.length, notified };
};

const HANDLERS: Record<string, Handler> = { lead_not_contacted: leadNotContacted, follow_up_due: followUpDue };

async function recordRun(db: SupabaseClient, workspaceId: string, key: string, trigger: RunTrigger, status: string, result: Record<string, unknown>, error?: string): Promise<string> {
  const row = unwrap<{ id: string }>(await db.from("automation_runs").insert({ workspace_id: workspaceId, workflow_key: key, trigger, status, result, error: error ?? null, finished_at: status === "running" ? null : new Date().toISOString() }).select("id").single());
  return row.id;
}

export async function runWorkflow(scope: AutomationScope, key: string, trigger: RunTrigger, now = new Date()): Promise<RunOutcome> {
  const { db, workspace } = scope;
  const wf = unwrap<{ enabled: boolean; name: string } | null>(await db.from("automation_workflows").select("enabled, name").eq("workspace_id", workspace.id).eq("key", key).maybeSingle());
  if (!wf) throw notFound("Workflow");
  const handler = HANDLERS[key];
  if (!handler) {
    const result = { reason: "This workflow is event-driven and runs automatically when the event occurs" };
    return { runId: await recordRun(db, workspace.id, key, trigger, "skipped", result), status: "skipped", result };
  }
  if (!wf.enabled) {
    const result = { reason: "Workflow is disabled" };
    return { runId: await recordRun(db, workspace.id, key, trigger, "skipped", result), status: "skipped", result };
  }
  const recent = unwrap<{ id: string }[]>(await db.from("automation_runs").select("id").eq("workspace_id", workspace.id).eq("workflow_key", key).eq("status", "running").gte("started_at", new Date(now.getTime() - 120_000).toISOString()).limit(1));
  if (recent.length) {
    const result = { reason: "Another run of this workflow is already in progress" };
    return { runId: await recordRun(db, workspace.id, key, trigger, "skipped", result), status: "skipped", result };
  }

  const runId = await recordRun(db, workspace.id, key, trigger, "running", {});
  try {
    const result = await handler(scope, now);
    await db.from("automation_runs").update({ status: "success", result, finished_at: new Date().toISOString() }).eq("id", runId).eq("workspace_id", workspace.id);
    await db.from("automation_workflows").update({ last_run_at: now.toISOString() }).eq("workspace_id", workspace.id).eq("key", key);
    return { runId, status: "success", result };
  } catch (e) {
    const message = (e as { message?: string })?.message ?? "Unknown error";
    await db.from("automation_runs").update({ status: "failed", error: message.slice(0, 500), finished_at: new Date().toISOString() }).eq("id", runId).eq("workspace_id", workspace.id);
    for (const m of await managerIds(scope).catch(() => [])) {
      await notify(db, { workspaceId: workspace.id, userId: m, type: "automation_failure", title: `Automation failed: ${wf.name}`, body: message.slice(0, 200), link: "/automation", dedupeKey: `automation_failure:${runId}:${m}` }).catch(() => undefined);
    }
    return { runId, status: "failed", result: {}, error: message };
  }
}

export async function toggleWorkflow(db: SupabaseClient, workspaceId: string, workflowId: string, enabled: boolean) {
  const res = await db.from("automation_workflows").update({ enabled }).eq("id", workflowId).eq("workspace_id", workspaceId).select("*").maybeSingle();
  if (res.error) throw res.error;
  if (!res.data) throw notFound("Workflow");
  return res.data;
}

/**
 * Optional outbound event to n8n. Core CRM never depends on it: failures are recorded, never thrown.
 * Requests are HMAC-signed; n8n receives only the minimum payload (ids, not customer PII).
 */
export async function emitToN8n(db: SupabaseClient, workspaceId: string, eventType: string, payload: Record<string, unknown>, idempotencyKey: string): Promise<{ dispatched: boolean }> {
  const { n8nBaseUrl, webhookSecret } = serverEnv();
  if (!n8nBaseUrl || !webhookSecret) return { dispatched: false };
  try {
    const ev = await db.from("automation_events").insert({ workspace_id: workspaceId, workflow_key: eventType, event_type: eventType, payload, idempotency_key: idempotencyKey }).select("id").single();
    if (ev.error) {
      if (ev.error.code === "23505") return { dispatched: false };
      throw ev.error;
    }
    const body = JSON.stringify({ workspace_id: workspaceId, event: eventType, payload });
    const ts = Math.floor(Date.now() / 1000);
    let status = "success";
    let error: string | undefined;
    try {
      const res = await fetch(`${n8nBaseUrl.replace(/\/$/, "")}/webhook/brokerflow/${eventType}`, {
        method: "POST", body, signal: AbortSignal.timeout(5000),
        headers: { "content-type": "application/json", "x-brokerflow-timestamp": String(ts), "x-brokerflow-signature": signPayload(webhookSecret, ts, body) },
      });
      if (!res.ok) throw new ApiError(502, "N8N_ERROR", `n8n responded ${res.status}`);
    } catch (e) {
      status = "failed";
      error = e instanceof Error ? e.message : "n8n unreachable";
    }
    await db.from("automation_runs").insert({ workspace_id: workspaceId, workflow_key: eventType, event_id: ev.data.id, trigger: "event", provider: "n8n", status, error: error ?? null, result: {}, finished_at: new Date().toISOString() });
    return { dispatched: status === "success" };
  } catch (e) {
    console.error("[n8n-emit]", e instanceof Error ? e.message : e);
    return { dispatched: false };
  }
}
