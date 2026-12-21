import type { NextRequest } from "next/server";
import { api, parseBody } from "@/lib/api/http";
import { requireApiContext } from "@/lib/auth/context";
import { assignLead } from "@/lib/services/leads";
import { assignSchema } from "@/lib/validation/lead";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return api(async () => {
    const ctx = await requireApiContext();
    const b = await parseBody(req, assignSchema);
    return assignLead(ctx, (await params).id, b.agent_id, b.reason);
  });
}
