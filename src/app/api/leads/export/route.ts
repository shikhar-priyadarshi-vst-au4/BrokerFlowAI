import { NextResponse, type NextRequest } from "next/server";
import { toApiError } from "@/lib/api/errors";
import { parseQuery } from "@/lib/api/http";
import { requireApiContext } from "@/lib/auth/context";
import { exportLeadsCsv } from "@/lib/services/leads";
import { leadListQuerySchema } from "@/lib/validation/lead";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireApiContext();
    const csv = await exportLeadsCsv(ctx, parseQuery(req, leadListQuerySchema));
    return new NextResponse(csv, {
      headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="leads-${new Date().toISOString().slice(0, 10)}.csv"`, "cache-control": "no-store" },
    });
  } catch (e) {
    const err = toApiError(e);
    return NextResponse.json({ error: { code: err.code, message: err.message } }, { status: err.status });
  }
}
