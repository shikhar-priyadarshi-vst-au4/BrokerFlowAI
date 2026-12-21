import type { NextRequest } from "next/server";
import { api, parseBody } from "@/lib/api/http";
import { requireApiContext } from "@/lib/auth/context";
import { bulkAssign } from "@/lib/services/leads";
import { bulkAssignSchema } from "@/lib/validation/lead";

export async function POST(req: NextRequest) {
  return api(async () => {
    const ctx = await requireApiContext();
    const b = await parseBody(req, bulkAssignSchema);
    return bulkAssign(ctx, b.lead_ids, b.agent_id);
  });
}
