import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { ApiError, toApiError } from "@/lib/api/errors";
import { serverEnv } from "@/lib/env";
import { verifySignature } from "@/lib/security/signature";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { runWorkflow, SCHEDULED_WORKFLOWS } from "@/lib/services/automation";
import { unwrap } from "@/lib/services/common";

const schema = z.object({ workflow: z.enum(SCHEDULED_WORKFLOWS), workspace_id: z.string().uuid().optional() });

/**
 * Inbound trigger from n8n (or any scheduler). Authenticated ONLY by an HMAC-SHA256 signature over
 * `${timestamp}.${rawBody}` with N8N_WEBHOOK_SECRET; stale timestamps are rejected. Uses the service role
 * because there is no user session, so every query is scoped by the workspace id being processed.
 */
export async function POST(req: NextRequest) {
  try {
    const { webhookSecret } = serverEnv();
    const raw = await req.text();
    if (!webhookSecret || !verifySignature(webhookSecret, { timestamp: req.headers.get("x-brokerflow-timestamp"), signature: req.headers.get("x-brokerflow-signature"), body: raw })) {
      throw new ApiError(401, "INVALID_SIGNATURE", "Signature verification failed");
    }
    let json: unknown;
    try { json = JSON.parse(raw); } catch { throw new ApiError(400, "INVALID_JSON", "Body must be JSON"); }
    const body = schema.parse(json);
    const admin = createAdminSupabase();
    let q = admin.from("workspaces").select("id, uncontacted_after_hours, escalate_to_manager").eq("is_active", true);
    if (body.workspace_id) q = q.eq("id", body.workspace_id);
    const workspaces = unwrap<{ id: string; uncontacted_after_hours: number; escalate_to_manager: boolean }[]>(await q.limit(500));
    const results = [];
    for (const workspace of workspaces) {
      const o = await runWorkflow({ db: admin, workspace, actorId: null }, body.workflow, "n8n");
      results.push({ workspace_id: workspace.id, status: o.status, result: o.result });
    }
    return NextResponse.json({ data: { processed: results.length, results } });
  } catch (e) {
    const err = toApiError(e);
    return NextResponse.json({ error: { code: err.code, message: err.message } }, { status: err.status });
  }
}
