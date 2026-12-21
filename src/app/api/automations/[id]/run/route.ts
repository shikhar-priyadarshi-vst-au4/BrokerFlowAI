import type { NextRequest } from "next/server";
import { api } from "@/lib/api/http";
import { notFound } from "@/lib/api/errors";
import { requirePermission, requireApiContext } from "@/lib/auth/context";
import { runWorkflow } from "@/lib/services/automation";
import { unwrap } from "@/lib/services/common";

/** Manual "Run now" for a scheduled workflow. Runs under the caller's RLS context. */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return api(async () => {
    const ctx = await requireApiContext();
    requirePermission(ctx, "automation.run");
    const wf = unwrap<{ key: string } | null>(await ctx.supabase.from("automation_workflows").select("key").eq("id", (await params).id).eq("workspace_id", ctx.workspaceId).maybeSingle());
    if (!wf) throw notFound("Workflow");
    return runWorkflow({ db: ctx.supabase, workspace: ctx.workspace, actorId: ctx.userId }, wf.key, "manual");
  });
}
