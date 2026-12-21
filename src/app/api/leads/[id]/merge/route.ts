import type { NextRequest } from "next/server";
import { api, parseBody } from "@/lib/api/http";
import { requireApiContext } from "@/lib/auth/context";
import { mergeLeads } from "@/lib/services/leads";
import { mergeSchema } from "@/lib/validation/lead";

/** Merges `secondary_id` INTO the lead in the URL. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return api(async () => {
    const ctx = await requireApiContext();
    await mergeLeads(ctx, (await params).id, (await parseBody(req, mergeSchema)).secondary_id);
    return { ok: true };
  });
}
