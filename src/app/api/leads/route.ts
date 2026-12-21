import { after, type NextRequest } from "next/server";
import { api, parseBody, parseQuery } from "@/lib/api/http";
import { requireApiContext } from "@/lib/auth/context";
import { createLead, listLeads } from "@/lib/services/leads";
import { emitToN8n } from "@/lib/services/automation";
import { leadInputSchema, leadListQuerySchema } from "@/lib/validation/lead";
import { z } from "zod";

export async function GET(req: NextRequest) {
  return api(async () => {
    const ctx = await requireApiContext();
    const q = parseQuery(req, leadListQuerySchema);
    const { items, total } = await listLeads(ctx, q);
    return { items, total, page: q.page, pageSize: q.pageSize };
  });
}

export async function POST(req: NextRequest) {
  return api(async () => {
    const ctx = await requireApiContext();
    const body = await parseBody(req, leadInputSchema.and(z.object({ allow_duplicate: z.boolean().optional() })));
    const { allow_duplicate, ...input } = body;
    const res = await createLead(ctx, input, allow_duplicate === true);
    if (res.kind === "created") {
      after(() => emitToN8n(ctx.supabase, ctx.workspaceId, "lead.created", { lead_id: res.lead.id }, `lead.created:${res.lead.id}`));
    }
    return res;
  }, 201);
}
