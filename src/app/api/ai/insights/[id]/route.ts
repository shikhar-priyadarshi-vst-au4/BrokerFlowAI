import type { NextRequest } from "next/server";
import { z } from "zod";
import { api, parseBody } from "@/lib/api/http";
import { requireApiContext } from "@/lib/auth/context";
import { resolveInsight } from "@/lib/services/ai";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return api(async () => {
    const ctx = await requireApiContext();
    const b = await parseBody(req, z.object({ action: z.enum(["apply", "dismiss"]) }));
    return resolveInsight(ctx, (await params).id, b.action);
  });
}
