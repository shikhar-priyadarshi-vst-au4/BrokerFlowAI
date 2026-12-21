import type { NextRequest } from "next/server";
import { api } from "@/lib/api/http";
import { ApiError } from "@/lib/api/errors";
import { requireApiContext } from "@/lib/auth/context";
import { importLeadsFromCsv } from "@/lib/services/leads";

const MAX_BYTES = 2_000_000;

/** POST text/csv (raw body) or multipart form with a `file` field. */
export async function POST(req: NextRequest) {
  return api(async () => {
    const ctx = await requireApiContext();
    let text: string;
    if ((req.headers.get("content-type") ?? "").includes("multipart/form-data")) {
      const file = (await req.formData()).get("file");
      if (!(file instanceof File)) throw new ApiError(400, "NO_FILE", "Attach a CSV file in the `file` field");
      if (file.size > MAX_BYTES) throw new ApiError(413, "FILE_TOO_LARGE", "CSV must be under 2 MB");
      text = await file.text();
    } else {
      text = await req.text();
      if (text.length > MAX_BYTES) throw new ApiError(413, "FILE_TOO_LARGE", "CSV must be under 2 MB");
    }
    return importLeadsFromCsv(ctx, text);
  }, 201);
}
