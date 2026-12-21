import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicEnv, serverEnv } from "@/lib/env";

/**
 * Service-role client: BYPASSES RLS. Allowed only for (1) the public lead webhook, (2) the signed
 * automation webhook, (3) workspace secret writes after an explicit owner check, (4) scripts/seed.ts.
 * Every caller must authorise the request itself and scope all queries by workspace_id.
 */
export function createAdminSupabase() {
  const key = serverEnv().serviceRoleKey;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not configured");
  return createClient(publicEnv().NEXT_PUBLIC_SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
