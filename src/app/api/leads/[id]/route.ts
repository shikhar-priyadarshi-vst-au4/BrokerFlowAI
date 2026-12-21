import type { NextRequest } from "next/server";
import { api, parseBody } from "@/lib/api/http";
import { requireApiContext } from "@/lib/auth/context";
import { archiveLead, getLeadDetail, updateLead } from "@/lib/services/leads";
import { leadUpdateSchema } from "@/lib/validation/lead";

type P = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: P) {
  return api(async () => getLeadDetail(await requireApiContext(), (await params).id));
}
export async function PATCH(req: NextRequest, { params }: P) {
  return api(async () => {
    const ctx = await requireApiContext();
    return updateLead(ctx, (await params).id, await parseBody(req, leadUpdateSchema));
  });
}
export async function DELETE(_req: NextRequest, { params }: P) {
  return api(async () => {
    await archiveLead(await requireApiContext(), (await params).id);
    return { ok: true };
  });
}
