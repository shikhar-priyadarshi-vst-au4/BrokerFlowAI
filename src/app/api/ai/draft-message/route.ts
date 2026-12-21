import type { NextRequest } from "next/server";
import { z } from "zod";
import { api, parseBody } from "@/lib/api/http";
import { requireApiContext } from "@/lib/auth/context";
import { DRAFT_PURPOSES } from "@/lib/ai/types";
import { generateInsight } from "@/lib/services/ai";

const schema = z.object({ lead_id: z.string().uuid(), purpose: z.enum(DRAFT_PURPOSES), channel: z.enum(["email", "whatsapp"]) });

/** Produces a DRAFT only. Nothing is sent: outbound delivery is Phase 3 and requires consent + human approval. */
export async function POST(req: NextRequest) {
  return api(async () => {
    const ctx = await requireApiContext();
    const b = await parseBody(req, schema);
    return generateInsight(ctx, b.lead_id, "draft_message", { purpose: b.purpose, channel: b.channel });
  }, 201);
}
