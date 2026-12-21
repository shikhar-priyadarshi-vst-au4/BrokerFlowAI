import type { NextRequest } from "next/server";
import { z } from "zod";
import { api, parseBody } from "@/lib/api/http";
import { requireApiContext } from "@/lib/auth/context";
import { listMembers, updateMember } from "@/lib/services/team";

export async function GET() {
  return api(async () => listMembers(await requireApiContext()));
}

const patchSchema = z.object({
  member_id: z.string().uuid(),
  role: z.enum(["manager", "agent"]).optional(),
  status: z.enum(["active", "disabled"]).optional(),
  is_available: z.boolean().optional(),
  locations: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
  property_types: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
});

export async function PATCH(req: NextRequest) {
  return api(async () => {
    const ctx = await requireApiContext();
    const { member_id, ...patch } = await parseBody(req, patchSchema);
    return updateMember(ctx, member_id, patch);
  });
}
