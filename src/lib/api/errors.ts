import { ZodError } from "zod";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

export const unauthenticated = () => new ApiError(401, "UNAUTHENTICATED", "Sign in required");
export const forbidden = (msg = "You do not have permission to do this") => new ApiError(403, "FORBIDDEN", msg);
export const notFound = (what = "Record") => new ApiError(404, "NOT_FOUND", `${what} not found`);

interface PostgrestLike {
  code?: string;
  message?: string;
}

export function toApiError(e: unknown): ApiError {
  if (e instanceof ApiError) return e;
  if (e instanceof ZodError) {
    return new ApiError(400, "VALIDATION_ERROR", "Some fields are invalid", e.issues.map((i) => ({ path: i.path.join("."), message: i.message })));
  }
  const pg = e as PostgrestLike;
  if (pg && typeof pg === "object" && typeof pg.code === "string") {
    if (pg.code === "42501") return forbidden();
    if (pg.code === "23505") return new ApiError(409, "CONFLICT", "That record already exists");
    if (pg.code === "23503") return new ApiError(400, "INVALID_REFERENCE", "A referenced record does not exist");
    if (pg.code === "23514" || pg.code === "22P02") return new ApiError(400, "VALIDATION_ERROR", "A value is not allowed");
    console.error("[db-error]", pg.code, pg.message);
  } else {
    console.error("[unhandled]", e instanceof Error ? e.message : e);
  }
  return new ApiError(500, "INTERNAL", "Something went wrong. Please try again.");
}
