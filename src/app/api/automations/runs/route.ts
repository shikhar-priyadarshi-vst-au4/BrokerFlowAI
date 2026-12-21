import type { NextRequest } from "next/server";
import { z } from "zod";
import { api, parseQuery } from "@/lib/api/http";
import { requireApiContext } from "@/lib/auth/context";
import { unwrap } from "@/lib/services/common";

export async function GET(req: NextRequest) {
  return api(async () => {
    const ctx = await requireApiContext();
    const { limit } = parseQuery(req, z.object({ limit: z.coerce.number().int().min(1).max(100).default(25) }));
    return unwrap(await ctx.supabase.from("automation_runs").select("*").eq("workspace_id", ctx.workspaceId).order("started_at", { ascending: false }).limit(limit));
  });
}
