import type { SupabaseClient } from "@supabase/supabase-js";

/** Throws the PostgREST error (mapped by toApiError) or returns typed data. */
export function unwrap<T>(res: { data: unknown; error: unknown }): T {
  if (res.error) throw res.error;
  return res.data as T;
}

export interface AuditEntry {
  workspaceId: string;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  before?: unknown;
  after?: unknown;
}

export async function writeAudit(db: SupabaseClient, e: AuditEntry): Promise<void> {
  const { error } = await db.from("audit_logs").insert({
    workspace_id: e.workspaceId,
    actor_id: e.actorId,
    action: e.action,
    entity_type: e.entityType,
    entity_id: e.entityId,
    before: e.before ?? null,
    after: e.after ?? null,
  });
  if (error) console.error("[audit-failed]", e.action, error.message);
}

export async function logActivity(
  db: SupabaseClient,
  a: { workspaceId: string; leadId: string; actorId: string | null; type: string; summary: string; metadata?: Record<string, unknown> },
): Promise<void> {
  const { error } = await db.from("lead_activities").insert({
    workspace_id: a.workspaceId,
    lead_id: a.leadId,
    actor_id: a.actorId,
    type: a.type,
    summary: a.summary,
    metadata: a.metadata ?? {},
  });
  if (error) throw error;
}

export interface NewNotification {
  workspaceId: string;
  userId: string;
  type: string;
  title: string;
  body?: string;
  link?: string;
  dedupeKey?: string;
}

/** Inserts a notification; a repeated dedupeKey is silently ignored (idempotent automation). */
export async function notify(db: SupabaseClient, n: NewNotification): Promise<boolean> {
  const { error } = await db.from("notifications").insert({
    workspace_id: n.workspaceId,
    user_id: n.userId,
    type: n.type,
    title: n.title,
    body: n.body ?? null,
    link: n.link ?? null,
    dedupe_key: n.dedupeKey ?? null,
  });
  if (error) {
    if (error.code === "23505") return false;
    throw error;
  }
  return true;
}
