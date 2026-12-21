export class ClientApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

/** Fetch wrapper for client components: unwraps `{data}` and throws a typed error for `{error}`. */
export async function apiFetch<T>(url: string, init?: Omit<RequestInit, "body"> & { json?: unknown; body?: BodyInit }): Promise<T> {
  const { json, headers, body: rawBody, ...rest } = init ?? {};
  let res: Response;
  try {
    res = await fetch(url, { ...rest, headers: { ...(json !== undefined ? { "content-type": "application/json" } : {}), ...headers }, body: json !== undefined ? JSON.stringify(json) : rawBody });
  } catch {
    throw new ClientApiError(0, "NETWORK", "Could not reach the server. Check your connection and try again.");
  }
  const body = (await res.json().catch(() => null)) as { data?: T; error?: { code: string; message: string; details?: unknown } } | null;
  if (!res.ok || !body || body.error) {
    throw new ClientApiError(res.status, body?.error?.code ?? "UNKNOWN", body?.error?.message ?? `Request failed (${res.status})`, body?.error?.details);
  }
  return body.data as T;
}
