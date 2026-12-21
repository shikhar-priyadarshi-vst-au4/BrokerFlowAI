import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { createServerSupabase } from "@/lib/supabase/server";
import { ApiError, unauthenticated } from "@/lib/api/errors";
import type { Role } from "@/lib/domain/constants";
import { can, type Action } from "@/lib/domain/permissions";
import { forbidden } from "@/lib/api/errors";

export interface WorkspaceInfo {
  id: string;
  name: string;
  timezone: string;
  locations: string[];
  assignment_strategy: "manual" | "round_robin" | "location" | "property_type" | "availability";
  uncontacted_after_hours: number;
  escalate_to_manager: boolean;
  ai_provider: "mock" | "openai" | "gemini";
  outbound_requires_review: boolean;
  is_active: boolean;
  is_demo: boolean;
}

export interface Ctx {
  supabase: SupabaseClient;
  userId: string;
  email: string;
  fullName: string;
  role: Role;
  workspace: WorkspaceInfo;
  workspaceId: string;
}

export function requirePermission(ctx: Ctx, action: Action): void {
  if (!can(ctx.role, action)) throw forbidden();
}

/**
 * Resolves the caller's identity and workspace ON THE SERVER. The workspace is derived from the caller's
 * membership row, never from a browser-supplied id.
 */
async function resolve(): Promise<{ ctx: Ctx } | { reason: "no-user" | "no-workspace" | "disabled" }> {
  const supabase = await createServerSupabase();
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) return { reason: "no-user" };

  const select = "role, workspaces(*), user_profiles(full_name, email)";
  const query = () =>
    supabase.from("workspace_members").select(select).eq("user_id", user.id).eq("status", "active").order("created_at").limit(1).maybeSingle();
  let { data: m, error } = await query();
  if (error) throw error;
  if (!m) {
    await supabase.rpc("accept_my_invitations");
    ({ data: m, error } = await query());
    if (error) throw error;
  }
  if (!m) return { reason: "no-workspace" };
  const ws = m.workspaces as unknown as WorkspaceInfo | null;
  const profile = m.user_profiles as unknown as { full_name: string; email: string | null } | null;
  if (!ws) return { reason: "no-workspace" };
  if (!ws.is_active) return { reason: "disabled" };
  return {
    ctx: {
      supabase,
      userId: user.id,
      email: user.email ?? profile?.email ?? "",
      fullName: profile?.full_name || user.email || "User",
      role: m.role as Role,
      workspace: ws,
      workspaceId: ws.id,
    },
  };
}

/** For server components and pages: redirects instead of throwing. */
export async function requirePageContext(): Promise<Ctx> {
  const r = await resolve();
  if ("ctx" in r) return r.ctx;
  if (r.reason === "no-user") redirect("/login");
  if (r.reason === "disabled") redirect("/login?error=workspace_disabled");
  redirect("/onboarding");
}

/** For route handlers: throws ApiError. */
export async function requireApiContext(): Promise<Ctx> {
  const r = await resolve();
  if ("ctx" in r) return r.ctx;
  if (r.reason === "no-user") throw unauthenticated();
  if (r.reason === "disabled") throw new ApiError(403, "WORKSPACE_DISABLED", "This workspace has been disabled");
  throw new ApiError(403, "NO_WORKSPACE", "Create or join a workspace first");
}

export async function getSessionUser() {
  const supabase = await createServerSupabase();
  const { data } = await supabase.auth.getUser();
  return { supabase, user: data.user };
}
