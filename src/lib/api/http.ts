import { NextResponse, type NextRequest } from "next/server";
import type { ZodType } from "zod";
import { ApiError, toApiError } from "./errors";

/** Runs a handler and converts the result/exception to the standard `{data}` / `{error}` envelope. */
export async function api<T>(fn: () => Promise<T>, successStatus = 200): Promise<NextResponse> {
  try {
    const data = await fn();
    return NextResponse.json({ data }, { status: successStatus });
  } catch (e) {
    const err = toApiError(e);
    return NextResponse.json({ error: { code: err.code, message: err.message, details: err.details } }, { status: err.status });
  }
}

export async function parseBody<T>(req: NextRequest, schema: ZodType<T, z_Def, unknown>): Promise<T> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    throw new ApiError(400, "INVALID_JSON", "Request body must be valid JSON");
  }
  return schema.parse(json);
}
type z_Def = import("zod").ZodTypeDef;

export function parseQuery<T>(req: NextRequest, schema: ZodType<T, z_Def, unknown>): T {
  const obj: Record<string, string> = {};
  req.nextUrl.searchParams.forEach((v, k) => {
    if (v !== "") obj[k] = v;
  });
  return schema.parse(obj);
}
