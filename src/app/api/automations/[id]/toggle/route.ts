import type { NextRequest } from "next/server";
import { z } from "zod";
import { api, parseBody } from "@/lib/api/http";
import { requirePermission, requireApiContext } from "@/lib/auth/context";
import { toggleWorkflow } from "@/lib/services/automation";
import { writeAudit } from "@/lib/services/common";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return api(async () => {
    const ctx = await requireApiContext();
    requirePermission(ctx, "automation.manage");
    const { enabled } = await parseBody(req, z.object({ enabled: z.boolean() }));
    const id = (await params).id;
    const wf = await toggleWorkflow(ctx.supabase, ctx.workspaceId, id, enabled);
    await writeAudit(ctx.supabase, { workspaceId: ctx.workspaceId, actorId: ctx.userId, action: enabled ? "workflow.enabled" : "workflow.disabled", entityType: "workflow", entityId: id });
    return wf;
  });
}
