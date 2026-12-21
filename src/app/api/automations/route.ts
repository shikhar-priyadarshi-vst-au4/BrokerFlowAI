import { api } from "@/lib/api/http";
import { requireApiContext } from "@/lib/auth/context";
import { unwrap } from "@/lib/services/common";

export async function GET() {
  return api(async () => {
    const ctx = await requireApiContext();
    return unwrap(await ctx.supabase.from("automation_workflows").select("*").eq("workspace_id", ctx.workspaceId).order("name"));
  });
}
