import type { ApiErrorBody } from "@/types/api";

/**
 * Typed fetch wrapper for the Ledgerly API (PRD §7).
 *
 * - Base URL: NEXT_PUBLIC_API_URL + /api/v1
 * - Cookie-based sessions (`credentials: "include"`)
 * - CSRF: the backend sets a readable CSRF cookie; we echo it back in
 *   the `X-CSRF-Token` header on state-changing requests (PRD §7.3/§9.1).
 * - Errors are normalized to `ApiError` from the documented envelope
 *   `{ error: { code, message, details? } }`.
 */

const RAW_BASE =
  process.env.NEXT_PUBLIC_API_URL ?? process.env.NEXT_PUBLIC_API_BASE ?? "";
export const API_BASE = `${RAW_BASE.replace(/\/$/, "")}/api/v1`;

/**
 * Cookie names the backend might use for the readable CSRF token.
 * `ledgerly_csrf` is this backend's configured name (settings.csrf_cookie_name);
 * the others are kept so the client tolerates alternate deployments.
 */
const CSRF_COOKIE_NAMES = ["ledgerly_csrf", "csrf_token", "csrftoken", "XSRF-TOKEN", "csrfToken"];

export const SESSION_EXPIRED_EVENT = "ledgerly:session-expired";

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details?: unknown;

  constructor(code: string, message: string, status: number, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.details = details;
  }

  /** The request never reached the API (offline, or a proxy/host error). Safe to queue. */
  get isUnreachable(): boolean {
    return this.code === "network_error" || this.code === "server_unreachable";
  }

  /** True when the error should surface as a form/field error rather than a toast. */
  get isValidationError(): boolean {
    return this.status === 422 || this.code === "validation_error";
  }
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.split("; ").find((c) => c.startsWith(`${name}=`));
  if (!match) return null;
  return decodeURIComponent(match.slice(name.length + 1));
}

export function getCsrfToken(): string | null {
  for (const name of CSRF_COOKIE_NAMES) {
    const value = readCookie(name);
    if (value) return value;
  }
  return null;
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export interface RequestOptions extends Omit<RequestInit, "body"> {
  /** JSON body — serialized automatically. */
  body?: unknown;
  /** Query params; undefined/null values are dropped. */
  query?: Record<string, string | number | boolean | null | undefined>;
  /** Skip the automatic session-expired broadcast (used by /auth/me probes). */
  quiet?: boolean;
  /** Abort signal. */
  signal?: AbortSignal;
}

function buildUrl(path: string, query?: RequestOptions["query"]): string {
  const url = path.startsWith("http") ? path : `${API_BASE}${path.startsWith("/") ? path : `/${path}`}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === "") continue;
    params.set(key, String(value));
  }
  const qs = params.toString();
  return qs ? `${url}${url.includes("?") ? "&" : "?"}${qs}` : url;
}

function broadcastSessionExpired(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT));
}

async function parseBody(res: Response): Promise<unknown> {
  if (res.status === 204) return null;
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/** Unwrap `{ data: ... }` if the backend wraps payloads; otherwise pass through. */
export function unwrap<T>(payload: unknown): T {
  if (payload && typeof payload === "object" && "data" in (payload as Record<string, unknown>)) {
    return (payload as { data: T }).data;
  }
  return payload as T;
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const { body, query, quiet, headers, ...rest } = options;
  const method = (rest.method ?? (body !== undefined ? "POST" : "GET")).toUpperCase();

  const finalHeaders = new Headers(headers);
  finalHeaders.set("Accept", "application/json");
  if (body !== undefined && !(body instanceof FormData)) {
    finalHeaders.set("Content-Type", "application/json");
  }
  if (!SAFE_METHODS.has(method)) {
    const csrf = getCsrfToken();
    if (csrf) finalHeaders.set("X-CSRF-Token", csrf);
  }

  let res: Response;
  try {
    res = await fetch(buildUrl(path, query), {
      ...rest,
      method,
      credentials: "include",
      headers: finalHeaders,
      body:
        body === undefined
          ? undefined
          : body instanceof FormData
            ? body
            : JSON.stringify(body),
    });
  } catch (cause) {
    // fetch rejects on network failure / offline.
    throw new ApiError(
      "network_error",
      "Could not reach the server. Check your connection and try again.",
      0,
      cause,
    );
  }

  const payload = await parseBody(res);

  if (!res.ok) {
    let code = `http_${res.status}`;
    let message = "Something went wrong. Please try again.";
    let details: unknown;
    if (payload && typeof payload === "object") {
      const envelope = payload as Partial<ApiErrorBody> & {
        detail?: unknown;
        message?: string;
      };
      if (envelope.error?.code) {
        code = envelope.error.code;
        message = envelope.error.message || message;
        details = envelope.error.details;
      } else if (envelope.detail) {
        details = envelope.detail;
        message =
          typeof envelope.detail === "string"
            ? envelope.detail
            : "Please check the highlighted fields and try again.";
        code = res.status === 422 ? "validation_error" : code;
      } else if (envelope.message) {
        message = envelope.message;
      }
    }

    // The API itself always answers errors with the JSON envelope. A 5xx
    // without it (or 502/503/504) came from a proxy or host in front of the
    // API: the server was not reached, which is the same as being offline
    // for saving purposes (PRD §8.3).
    const hasEnvelope =
      Boolean(payload) && typeof payload === "object" && Boolean((payload as Partial<ApiErrorBody>).error?.code);
    if ([502, 503, 504].includes(res.status) || (res.status >= 500 && !hasEnvelope)) {
      code = "server_unreachable";
      message = "Could not reach the server. Your record is safe on this device and will be backed up later.";
    }

    if (res.status === 401 && !quiet) {
      broadcastSessionExpired();
    }
    if (res.status === 422 && code === `http_${res.status}`) {
      code = "validation_error";
    }

    throw new ApiError(code, message, res.status, details);
  }

  return unwrap<T>(payload);
}

/** Convert a `validation_error` details payload into `{ field: message }`. */
export function fieldErrorsFrom(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError) || !error.details) return {};
  const details = error.details;
  const out: Record<string, string> = {};
  const assign = (key: string, value: unknown) => {
    if (typeof value === "string") out[key] = value;
    else if (Array.isArray(value) && typeof value[0] === "string") out[key] = value[0];
    else if (value && typeof value === "object" && "msg" in value) {
      out[key] = String((value as { msg: unknown }).msg);
    }
  };
  if (Array.isArray(details)) {
    // FastAPI/Pydantic style: [{ loc: ["body","field"], msg: "..." }]
    for (const item of details) {
      if (item && typeof item === "object" && "loc" in item) {
        const loc = (item as { loc: unknown[] }).loc;
        const key = String(loc[loc.length - 1] ?? "form");
        assign(key, (item as { msg?: unknown }).msg ?? (item as { msg?: string }).msg);
      }
    }
  } else if (typeof details === "object") {
    for (const [key, value] of Object.entries(details as Record<string, unknown>)) {
      assign(key, value);
    }
  }
  return out;
}

/** Friendly message for any thrown error (toast helper). */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === "network_error") return error.message;
    return error.message;
  }
  if (error instanceof Error) return error.message;
  return "Something went wrong. Please try again.";
}
