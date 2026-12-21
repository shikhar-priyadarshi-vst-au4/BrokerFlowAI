import type { NextRequest } from "next/server";
import { z } from "zod";
import { api, parseBody } from "@/lib/api/http";
import { requireApiContext } from "@/lib/auth/context";
import { listNotifications, markRead } from "@/lib/services/notifications";

export async function GET() {
  return api(async () => listNotifications(await requireApiContext()));
}

const schema = z.union([z.object({ all: z.literal(true) }), z.object({ ids: z.array(z.string().uuid()).min(1).max(100) })]);
export async function POST(req: NextRequest) {
  return api(async () => {
    const ctx = await requireApiContext();
    const b = await parseBody(req, schema);
    await markRead(ctx, "all" in b ? "all" : b.ids);
    return { ok: true };
  });
}
