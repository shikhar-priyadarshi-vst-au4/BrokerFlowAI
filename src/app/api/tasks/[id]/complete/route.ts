import type { NextRequest } from "next/server";
import { api } from "@/lib/api/http";
import { requireApiContext } from "@/lib/auth/context";
import { completeTask } from "@/lib/services/tasks";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return api(async () => completeTask(await requireApiContext(), (await params).id));
}
