import type { NextRequest } from "next/server";
import { api, parseBody } from "@/lib/api/http";
import { requireApiContext } from "@/lib/auth/context";
import { addNote } from "@/lib/services/leads";
import { noteSchema } from "@/lib/validation/lead";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return api(async () => {
    const ctx = await requireApiContext();
    return addNote(ctx, (await params).id, (await parseBody(req, noteSchema)).body);
  }, 201);
}
