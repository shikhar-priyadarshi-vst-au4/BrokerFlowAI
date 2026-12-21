import { after, NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { ApiError, toApiError } from "@/lib/api/errors";
import { RateLimiter } from "@/lib/security/rate-limit";
import { verifyIntakeKey } from "@/lib/security/signature";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { emitToN8n } from "@/lib/services/automation";
import { unwrap } from "@/lib/services/common";
import { createLeadCore } from "@/lib/services/leads";
import { leadInputSchema, publicEnquirySchema } from "@/lib/validation/lead";

const limiter = new RateLimiter(20, 60_000);
const MAX_BODY = 20_000;

/**
 * Public website-enquiry endpoint.
 *   Headers: x-workspace-id, x-api-key (generated in Settings; stored only as a SHA-256 hash)
 * Protections: per-IP + per-workspace rate limit, body size cap, strict schema (unknown fields rejected),
 * honeypot field `website`, constant-time key comparison, uniform error responses for bad credentials.
 * Duplicate enquiries are recorded as activity on the existing lead; no existing-lead data is returned.
 */
export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    const workspaceId = req.headers.get("x-workspace-id") ?? "";
    const rl = limiter.check(`${ip}:${workspaceId}`);
    if (!rl.allowed) {
      return NextResponse.json({ error: { code: "RATE_LIMITED", message: "Too many requests" } }, { status: 429, headers: { "retry-after": String(rl.retryAfterSeconds) } });
    }
    const raw = await req.text();
    if (raw.length > MAX_BODY) throw new ApiError(413, "BODY_TOO_LARGE", "Payload too large");
    if (!z.string().uuid().safeParse(workspaceId).success) throw new ApiError(401, "UNAUTHORIZED", "Invalid credentials");

    const admin = createAdminSupabase();
    const secret = unwrap<{ intake_key_hash: string | null } | null>(await admin.from("workspace_secrets").select("intake_key_hash").eq("workspace_id", workspaceId).maybeSingle());
    if (!verifyIntakeKey(req.headers.get("x-api-key"), secret?.intake_key_hash ?? null)) throw new ApiError(401, "UNAUTHORIZED", "Invalid credentials");
    const ws = unwrap<{ id: string; assignment_strategy: "manual" | "round_robin" | "location" | "property_type" | "availability"; is_active: boolean } | null>(
      await admin.from("workspaces").select("id, assignment_strategy, is_active").eq("id", workspaceId).maybeSingle(),
    );
    if (!ws || !ws.is_active) throw new ApiError(401, "UNAUTHORIZED", "Invalid credentials");

    let json: unknown;
    try { json = JSON.parse(raw); } catch { throw new ApiError(400, "INVALID_JSON", "Body must be JSON"); }
    const e = publicEnquirySchema.parse(json);

    const input = leadInputSchema.parse({
      customer_name: e.name, mobile: e.mobile, email: e.email, property_type: e.property_type, transaction_type: e.transaction_type,
      preferred_location: e.preferred_location, budget_min: e.budget_min, budget_max: e.budget_max, bedrooms: e.bedrooms, campaign_name: e.campaign_name,
      whatsapp_consent: e.whatsapp_consent ? "granted" : "unknown", email_consent: e.email_consent ? "granted" : "unknown",
      consent_source: e.whatsapp_consent || e.email_consent ? "Website enquiry form" : undefined,
    });
    const res = await createLeadCore(admin, ws.id, input, { actorId: null, strategy: ws.assignment_strategy, sourceName: "Website", initialNote: e.message, repeatEnquiryMode: true });
    if (res.kind === "created") {
      await admin.from("automation_runs").insert({ workspace_id: ws.id, workflow_key: "new_lead_received", trigger: "event", provider: "local", status: "success", result: { lead_id: res.lead.id, assignment: res.assignmentReason }, finished_at: new Date().toISOString() });
      await admin.from("automation_workflows").update({ last_run_at: new Date().toISOString() }).eq("workspace_id", ws.id).eq("key", "new_lead_received");
      after(() => emitToN8n(admin, ws.id, "lead.created", { lead_id: res.lead.id }, `lead.created:${res.lead.id}`));
    }
    return NextResponse.json({ data: { received: true } }, { status: 202 });
  } catch (err) {
    const apiErr = toApiError(err);
    return NextResponse.json({ error: { code: apiErr.code, message: apiErr.message, details: apiErr.status === 400 ? apiErr.details : undefined } }, { status: apiErr.status });
  }
}
