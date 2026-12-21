import "server-only";
import type { Ctx } from "@/lib/auth/context";
import type { NotificationRow } from "@/types/db";
import { unwrap } from "./common";

export async function listNotifications(ctx: Ctx, limit = 20): Promise<{ items: NotificationRow[]; unread: number }> {
  const [items, unread] = await Promise.all([
    ctx.supabase.from("notifications").select("id, type, title, body, link, read_at, created_at").eq("user_id", ctx.userId).eq("workspace_id", ctx.workspaceId).order("created_at", { ascending: false }).limit(limit),
    ctx.supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", ctx.userId).eq("workspace_id", ctx.workspaceId).is("read_at", null),
  ]);
  if (unread.error) throw unread.error;
  return { items: unwrap<NotificationRow[]>(items), unread: unread.count ?? 0 };
}

export async function markRead(ctx: Ctx, ids: string[] | "all"): Promise<void> {
  let q = ctx.supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", ctx.userId).eq("workspace_id", ctx.workspaceId).is("read_at", null);
  if (ids !== "all") q = q.in("id", ids);
  unwrap(await q);
}
