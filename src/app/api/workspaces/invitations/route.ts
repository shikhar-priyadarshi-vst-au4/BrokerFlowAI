import type { NextRequest } from "next/server";
import { z } from "zod";
import { api, parseBody, parseQuery } from "@/lib/api/http";
import { requireApiContext } from "@/lib/auth/context";
import { inviteMember, listInvitations, revokeInvitation } from "@/lib/services/team";
import { inviteSchema } from "@/lib/validation/lead";

export async function GET() {
  return api(async () => listInvitations(await requireApiContext()));
}
export async function POST(req: NextRequest) {
  return api(async () => {
    const ctx = await requireApiContext();
    const b = await parseBody(req, inviteSchema);
    return inviteMember(ctx, b.email, b.role);
  }, 201);
}
export async function DELETE(req: NextRequest) {
  return api(async () => {
    const ctx = await requireApiContext();
    const { id } = parseQuery(req, z.object({ id: z.string().uuid() }));
    await revokeInvitation(ctx, id);
    return { ok: true };
  });
}
