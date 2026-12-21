import type { NextRequest } from "next/server";
import { api, parseBody } from "@/lib/api/http";
import { requireApiContext } from "@/lib/auth/context";
import { updateTask } from "@/lib/services/tasks";
import { taskUpdateSchema } from "@/lib/validation/lead";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return api(async () => {
    const ctx = await requireApiContext();
    return updateTask(ctx, (await params).id, await parseBody(req, taskUpdateSchema));
  });
}
