import type { NextRequest } from "next/server";
import { z } from "zod";
import { api, parseBody, parseQuery } from "@/lib/api/http";
import { requireApiContext } from "@/lib/auth/context";
import { createTask, listTasks } from "@/lib/services/tasks";
import { taskInputSchema } from "@/lib/validation/lead";

const viewSchema = z.object({ view: z.enum(["mine", "today", "upcoming", "overdue", "completed", "team"]).default("mine") });

export async function GET(req: NextRequest) {
  return api(async () => listTasks(await requireApiContext(), parseQuery(req, viewSchema).view));
}
export async function POST(req: NextRequest) {
  return api(async () => {
    const ctx = await requireApiContext();
    return createTask(ctx, await parseBody(req, taskInputSchema));
  }, 201);
}
