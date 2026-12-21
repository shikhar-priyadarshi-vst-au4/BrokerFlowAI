import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ApiError, notFound } from "@/lib/api/errors";
import { requirePermission, type Ctx } from "@/lib/auth/context";
import type { TaskView } from "@/lib/domain/automation";
import { dayBounds } from "@/lib/time";
import type { TaskInput } from "@/lib/validation/lead";
import type { TaskRow } from "@/types/db";
import { logActivity, unwrap } from "./common";

const TASK_SELECT = "*, leads(customer_name, mobile), assignee:user_profiles!follow_up_tasks_assigned_to_fkey(id, full_name, email)";

export async function listTasks(ctx: Ctx, view: TaskView, now = new Date()): Promise<TaskRow[]> {
  const { start, end } = dayBounds(now, ctx.workspace.timezone);
  let q = ctx.supabase.from("follow_up_tasks").select(TASK_SELECT).eq("workspace_id", ctx.workspaceId);
  switch (view) {
    case "mine":
      q = q.eq("status", "open").eq("assigned_to", ctx.userId).order("due_at");
      break;
    case "today":
      q = q.eq("status", "open").gte("due_at", start.toISOString()).lt("due_at", end.toISOString()).order("due_at");
      if (ctx.role === "agent") q = q.eq("assigned_to", ctx.userId);
      break;
    case "upcoming":
      q = q.eq("status", "open").gte("due_at", end.toISOString()).order("due_at");
      if (ctx.role === "agent") q = q.eq("assigned_to", ctx.userId);
      break;
    case "overdue":
      q = q.eq("status", "open").lt("due_at", now.toISOString()).order("due_at");
      if (ctx.role === "agent") q = q.eq("assigned_to", ctx.userId);
      break;
    case "completed":
      q = q.eq("status", "completed").order("completed_at", { ascending: false });
      if (ctx.role === "agent") q = q.eq("assigned_to", ctx.userId);
      break;
    case "team":
      requirePermission(ctx, "task.view_team");
      q = q.eq("status", "open").order("due_at");
      break;
  }
  return unwrap<TaskRow[]>(await q.limit(200));
}

/** Keeps leads.next_follow_up_at equal to the earliest open task (or null). */
export async function refreshNextFollowUp(db: SupabaseClient, workspaceId: string, leadId: string): Promise<void> {
  const next = unwrap<{ due_at: string }[]>(await db.from("follow_up_tasks").select("due_at").eq("workspace_id", workspaceId).eq("lead_id", leadId).eq("status", "open").order("due_at").limit(1));
  unwrap(await db.from("leads").update({ next_follow_up_at: next[0]?.due_at ?? null }).eq("id", leadId).eq("workspace_id", workspaceId));
}

export async function createTask(ctx: Ctx, input: TaskInput): Promise<TaskRow> {
  const lead = unwrap<{ id: string; assigned_agent_id: string | null; customer_name: string } | null>(
    await ctx.supabase.from("leads").select("id, assigned_agent_id, customer_name").eq("id", input.lead_id).eq("workspace_id", ctx.workspaceId).maybeSingle(),
  );
  if (!lead) throw notFound("Lead");
  let assignee = input.assigned_to ?? lead.assigned_agent_id ?? ctx.userId;
  if (ctx.role === "agent") assignee = ctx.userId;
  const task = unwrap<TaskRow>(
    await ctx.supabase.from("follow_up_tasks").insert({
      workspace_id: ctx.workspaceId, lead_id: lead.id, assigned_to: assignee, title: input.title, description: input.description ?? null,
      due_at: input.due_at, priority: input.priority, task_type: input.task_type, created_by: ctx.userId,
    }).select(TASK_SELECT).single(),
  );
  await logActivity(ctx.supabase, { workspaceId: ctx.workspaceId, leadId: lead.id, actorId: ctx.userId, type: "task_created", summary: `Follow-up scheduled: ${input.title}`, metadata: { task_id: task.id, due_at: input.due_at } });
  await refreshNextFollowUp(ctx.supabase, ctx.workspaceId, lead.id);
  return task;
}

export async function completeTask(ctx: Ctx, taskId: string): Promise<TaskRow> {
  const existing = unwrap<TaskRow | null>(await ctx.supabase.from("follow_up_tasks").select("*").eq("id", taskId).eq("workspace_id", ctx.workspaceId).maybeSingle());
  if (!existing) throw notFound("Task");
  if (existing.status !== "open") throw new ApiError(409, "ALREADY_CLOSED", "This task is already closed");
  const task = unwrap<TaskRow>(await ctx.supabase.from("follow_up_tasks").update({ status: "completed", completed_at: new Date().toISOString() }).eq("id", taskId).eq("workspace_id", ctx.workspaceId).eq("status", "open").select("*").single());
  await logActivity(ctx.supabase, { workspaceId: ctx.workspaceId, leadId: task.lead_id, actorId: ctx.userId, type: "task_completed", summary: `Follow-up completed: ${task.title}`, metadata: { task_id: task.id } });
  await refreshNextFollowUp(ctx.supabase, ctx.workspaceId, task.lead_id);
  return task;
}

export async function updateTask(ctx: Ctx, taskId: string, patch: Record<string, unknown>): Promise<TaskRow> {
  const existing = unwrap<TaskRow | null>(await ctx.supabase.from("follow_up_tasks").select("*").eq("id", taskId).eq("workspace_id", ctx.workspaceId).maybeSingle());
  if (!existing) throw notFound("Task");
  if (ctx.role === "agent" && "assigned_to" in patch && patch.assigned_to !== ctx.userId) throw new ApiError(403, "FORBIDDEN", "Agents cannot reassign tasks");
  const task = unwrap<TaskRow>(await ctx.supabase.from("follow_up_tasks").update(patch).eq("id", taskId).eq("workspace_id", ctx.workspaceId).select("*").single());
  await refreshNextFollowUp(ctx.supabase, ctx.workspaceId, task.lead_id);
  return task;
}
