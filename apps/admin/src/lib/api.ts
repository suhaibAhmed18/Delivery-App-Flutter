import "server-only";

import { env } from "@/lib/env";

/** What the service answers when it refuses a request: a code, and for a form the wrong fields. */
export class ServiceError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly fields: readonly string[] = [],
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
    let fields: string[] = [];
    try {
      const body = (await response.json()) as { code?: unknown; fields?: unknown };
      if (typeof body.code === "string") code = body.code;
      if (Array.isArray(body.fields)) fields = body.fields.filter((f): f is string => typeof f === "string");
    } catch {
      // Not JSON: keep "internal".
    }
    throw new ServiceError(response.status, code, fields);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}
