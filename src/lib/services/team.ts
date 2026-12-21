import "server-only";
import { ApiError, notFound } from "@/lib/api/errors";
import { requirePermission, type Ctx } from "@/lib/auth/context";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { generateIntakeKey, hashKey } from "@/lib/security/signature";
import type { MemberRow } from "@/types/db";
import { unwrap, writeAudit } from "./common";

export async function listMembers(ctx: Ctx): Promise<MemberRow[]> {
  return unwrap<MemberRow[]>(await ctx.supabase.from("workspace_members").select("id, user_id, role, status, is_available, locations, property_types, last_assigned_at, user_profiles(id, full_name, email)").eq("workspace_id", ctx.workspaceId).order("created_at"));
}

export async function listInvitations(ctx: Ctx) {
  if (ctx.role === "agent") return [];
  return unwrap<{ id: string; email: string; role: string; status: string; created_at: string }[]>(await ctx.supabase.from("workspace_invitations").select("id, email, role, status, created_at").eq("workspace_id", ctx.workspaceId).eq("status", "pending").order("created_at", { ascending: false }));
}

export async function inviteMember(ctx: Ctx, email: string, role: "manager" | "agent") {
  requirePermission(ctx, "team.invite");
  const existing = unwrap<{ id: string }[]>(await ctx.supabase.from("workspace_members").select("id, user_profiles!inner(email)").eq("workspace_id", ctx.workspaceId).ilike("user_profiles.email", email).limit(1));
  if (existing.length) throw new ApiError(409, "ALREADY_MEMBER", "That person is already on your team");
  const inv = unwrap<{ id: string }>(await ctx.supabase.from("workspace_invitations").insert({ workspace_id: ctx.workspaceId, email, role, invited_by: ctx.userId }).select("id").single());
  await writeAudit(ctx.supabase, { workspaceId: ctx.workspaceId, actorId: ctx.userId, action: "invitation.created", entityType: "invitation", entityId: inv.id, after: { email, role } });
  return inv;
}

export async function revokeInvitation(ctx: Ctx, id: string) {
  requirePermission(ctx, "team.invite");
  const res = await ctx.supabase.from("workspace_invitations").update({ status: "revoked" }).eq("id", id).eq("workspace_id", ctx.workspaceId).eq("status", "pending").select("id");
  if (res.error) throw res.error;
  if (!res.data?.length) throw notFound("Invitation");
  await writeAudit(ctx.supabase, { workspaceId: ctx.workspaceId, actorId: ctx.userId, action: "invitation.revoked", entityType: "invitation", entityId: id });
}

export interface MemberPatch {
  role?: "manager" | "agent";
  status?: "active" | "disabled";
  is_available?: boolean;
  locations?: string[];
  property_types?: string[];
}

export async function updateMember(ctx: Ctx, memberId: string, patch: MemberPatch) {
  requirePermission(ctx, "team.manage");
  const target = unwrap<{ id: string; user_id: string; role: string } | null>(await ctx.supabase.from("workspace_members").select("id, user_id, role").eq("id", memberId).eq("workspace_id", ctx.workspaceId).maybeSingle());
  if (!target) throw notFound("Member");
  if (target.role === "owner") throw new ApiError(400, "OWNER_PROTECTED", "The workspace owner cannot be changed here");
  const after = unwrap(await ctx.supabase.from("workspace_members").update(patch).eq("id", memberId).eq("workspace_id", ctx.workspaceId).select("*").single());
  await writeAudit(ctx.supabase, { workspaceId: ctx.workspaceId, actorId: ctx.userId, action: "member.updated", entityType: "member", entityId: memberId, before: { role: target.role }, after: patch });
  return after;
}

export async function updateWorkspace(ctx: Ctx, patch: Record<string, unknown>) {
  requirePermission(ctx, "workspace.settings");
  const after = unwrap(await ctx.supabase.from("workspaces").update(patch).eq("id", ctx.workspaceId).select("*").single());
  await writeAudit(ctx.supabase, { workspaceId: ctx.workspaceId, actorId: ctx.userId, action: "workspace.updated", entityType: "workspace", entityId: ctx.workspaceId, before: ctx.workspace, after: patch });
  return after;
}

/** Returns the plaintext key ONCE; only its SHA-256 hash is stored, in a table users cannot read. */
export async function regenerateIntakeKey(ctx: Ctx): Promise<{ key: string }> {
  requirePermission(ctx, "workspace.settings");
  const key = generateIntakeKey();
  const admin = createAdminSupabase();
  unwrap(await admin.from("workspace_secrets").upsert({ workspace_id: ctx.workspaceId, intake_key_hash: hashKey(key), intake_key_created_at: new Date().toISOString() }));
  await writeAudit(ctx.supabase, { workspaceId: ctx.workspaceId, actorId: ctx.userId, action: "intake_key.regenerated", entityType: "workspace", entityId: ctx.workspaceId });
  return { key };
}
