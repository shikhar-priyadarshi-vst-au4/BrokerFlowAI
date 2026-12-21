import type { NextRequest } from "next/server";
import { api, parseBody } from "@/lib/api/http";
import { requireApiContext } from "@/lib/auth/context";
import { updateWorkspace } from "@/lib/services/team";
import { workspaceSettingsSchema } from "@/lib/validation/lead";

export async function GET() {
  return api(async () => {
    const ctx = await requireApiContext();
    return { workspace: ctx.workspace, role: ctx.role, user: { id: ctx.userId, email: ctx.email, name: ctx.fullName } };
  });
}

export async function PATCH(req: NextRequest) {
  return api(async () => {
    const ctx = await requireApiContext();
    return updateWorkspace(ctx, await parseBody(req, workspaceSettingsSchema));
  });
}
