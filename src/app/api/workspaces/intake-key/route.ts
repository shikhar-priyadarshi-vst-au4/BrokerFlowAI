import { api } from "@/lib/api/http";
import { requireApiContext } from "@/lib/auth/context";
import { regenerateIntakeKey } from "@/lib/services/team";

/** Generates a new website-form API key. The plaintext is returned once and never stored. */
export async function POST() {
  return api(async () => regenerateIntakeKey(await requireApiContext()), 201);
}
