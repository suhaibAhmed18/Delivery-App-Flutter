import "server-only";

import { env } from "@/lib/env";

/** What the service answers when it refuses a request: `{ code }` only. */
export class ServiceError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(`Service refused (${status} ${code})`);
  }
}

interface Call {
  token: string;
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  /** For money and state changes, so a retried request acts once. */
  idempotencyKey?: string;
}

/**
 * Calls the service as the signed-in person. Only the server calls it, so
 * tokens never reach the page. Throws ServiceError on any refusal and when
 * the service cannot be reached (code "unavailable").
 */
export async function callService<T>(path: string, call: Call): Promise<T> {
  const headers: Record<string, string> = {
    authorization: `Bearer ${call.token}`,
    accept: "application/json",
  };
  if (call.body !== undefined) headers["content-type"] = "application/json";
  if (call.idempotencyKey) headers["idempotency-key"] = call.idempotencyKey;

  let response: Response;
  try {
    response = await fetch(new URL(path, env().API_URL), {
      method: call.method ?? "GET",
      headers,
      body: call.body === undefined ? undefined : JSON.stringify(call.body),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new ServiceError(503, "unavailable");
  }

  if (!response.ok) {
    let code = "internal";
    try {
      const body = (await response.json()) as { code?: unknown };
      if (typeof body.code === "string") code = body.code;
    } catch {
      // Not JSON: keep "internal".
    }
    throw new ServiceError(response.status, code);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}
