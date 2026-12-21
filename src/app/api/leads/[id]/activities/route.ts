import type { NextRequest } from "next/server";
import { z } from "zod";
import { api, parseBody } from "@/lib/api/http";
import { requireApiContext } from "@/lib/auth/context";
import { CONTACT_TYPES, logContact } from "@/lib/services/leads";

const schema = z.object({ type: z.enum(CONTACT_TYPES), summary: z.string().trim().min(1).max(500) });

/** Logs a contact attempt (call/WhatsApp/email/meeting). Updates last_contacted_at; moves New → Contacted. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return api(async () => {
    const ctx = await requireApiContext();
    const b = await parseBody(req, schema);
    await logContact(ctx, (await params).id, b.type, b.summary);
    return { ok: true };
  }, 201);
}
