import type { NextRequest } from "next/server";
import { z } from "zod";
import { api, parseBody } from "@/lib/api/http";
import { requireApiContext } from "@/lib/auth/context";
import { generateInsight } from "@/lib/services/ai";

export async function POST(req: NextRequest) {
  return api(async () => {
    const ctx = await requireApiContext();
    const b = await parseBody(req, z.object({ lead_id: z.string().uuid() }));
    return generateInsight(ctx, b.lead_id, "classification");
  }, 201);
}
