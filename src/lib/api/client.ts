import { env } from "@/lib/env";
import { getDataSource } from "@/lib/api/dataSource";
/**
 * Thin fetch wrapper for the Refract backend (see refract-backend/src/routes/*.ts
 * for the source of truth on these shapes). Defaults to a local dev server;
 * override with NEXT_PUBLIC_API_URL in production.
 *
 * The backend is not always running in this environment, so every call site
 * that uses this client is expected to catch `ApiUnreachableError` and fall
 * back to a clearly-labeled fixture — see src/lib/fixtures/.
 */
export const API_BASE_URL = env.NEXT_PUBLIC_API_URL;

/** Active data source mode, resolved via the shared helper in dataSource.ts. */
export const DATA_SOURCE = getDataSource();

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public details?: unknown,
    public code?: string
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export class ApiUnreachableError extends Error {
  constructor(cause: unknown) {
    super("Refract API is unreachable");
    this.name = "ApiUnreachableError";
    this.cause = cause;
  }
}

interface RequestOptions {
  method?: "GET" | "POST";
  body?: unknown;
  signal?: AbortSignal;
  idempotencyKey?: string;
}

export async function apiRequest<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  return request<T>(`${API_BASE_URL}${path}`, opts);
}

export async function request<T>(url: string, opts: RequestOptions = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: opts.method ?? "GET",
      headers: {
        ...(opts.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(opts.idempotencyKey ? { "Idempotency-Key": opts.idempotencyKey } : {}),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: opts.signal,
    });
  } catch (err) {
    throw new ApiUnreachableError(err);
  }

  const isJson = res.headers.get("content-type")?.includes("application/json");
  const payload = isJson ? await res.json().catch(() => null) : null;

  if (!res.ok) {
    const message = payload?.message ?? payload?.error ?? res.statusText;
    throw new ApiError(message, res.status, payload, payload?.code);
  }
  return payload as T;
}
