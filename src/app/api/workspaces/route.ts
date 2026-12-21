import type { NextRequest } from "next/server";
import { api, parseBody } from "@/lib/api/http";
import { unauthenticated } from "@/lib/api/errors";
import { getSessionUser } from "@/lib/auth/context";
import { unwrap } from "@/lib/services/common";
import { workspaceCreateSchema } from "@/lib/validation/lead";

/** POST /api/workspaces: creates a workspace owned by the signed-in user (via the create_workspace RPC). */
export async function POST(req: NextRequest) {
  return api(async () => {
    const { supabase, user } = await getSessionUser();
    if (!user) throw unauthenticated();
    const b = await parseBody(req, workspaceCreateSchema);
    const id = unwrap<string>(await supabase.rpc("create_workspace", { p_name: b.name, p_timezone: b.timezone, p_locations: b.locations, p_contact_email: b.contact_email ?? null, p_contact_phone: b.contact_phone ?? null }));
    return { id };
  }, 201);
}
