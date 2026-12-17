import {
  CSRF_COOKIE,
  CSRF_HEADER,
  DEVICE_ID_HEADER,
  type ApiSuccess,
  type AuthResult,
} from "@wafferli/shared";
import { ApiRequestError, clientError, toRequestError } from "./errors";

const TIMEOUT_MS = 20_000;

/** Server types, as they look after JSON: a Date becomes text. */
export type Json<T> = T extends Date
  ? string
  : T extends (infer U)[]
    ? Json<U>[]
    : T extends object
      ? { [K in keyof T]: Json<T[K]> }
      : T;

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  query?: Record<string, string | number | boolean | null | undefined>;
  signal?: AbortSignal;
}

function readCookie(name: string): string | null {
  const row = document.cookie.split("; ").find((part) => part.startsWith(`${name}=`));
  return row ? decodeURIComponent(row.slice(name.length + 1)) : null;
}

/** The CSRF cookie lives as long as the session, so it tells whether a renewal is worth trying. */
export const mayHaveSession = () => readCookie(CSRF_COOKIE) !== null;

/** Counts sign-in failures per device, and names this browser's push subscription. */
export function getDeviceId(): string {
  const key = "wf_device";
  try {
    const known = localStorage.getItem(key);
    if (known) return known;
    const id = crypto.randomUUID();
    localStorage.setItem(key, id);
    return id;
  } catch {
    return ""; // storage is blocked; the server then makes one up
  }
}

function buildUrl(path: string, query: RequestOptions["query"] = {}): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
  }
  const text = params.toString();
  return `/api/v1${path}${text ? `?${text}` : ""}`;
}

async function send<T>(
  path: string,
  { method = "GET", body, query, signal }: RequestOptions,
): Promise<ApiSuccess<T>> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const device = getDeviceId();
  if (device) headers[DEVICE_ID_HEADER] = device;
  const csrf = method === "GET" ? null : readCookie(CSRF_COOKIE);
  if (csrf) headers[CSRF_HEADER] = csrf;

  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  let response: Response;
  let text: string;
  try {
    response = await fetch(buildUrl(path, query), {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      credentials: "same-origin",
      cache: "no-store",
    });
    text = await response.text();
  } catch (error) {
    if (signal?.aborted) throw error; // the page no longer wants the answer
    throw clientError(timeout.aborted ? "TIMEOUT" : "NETWORK_ERROR");
  }

  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    // An error page instead of JSON; handled below.
  }
  if (response.ok && json && typeof json === "object" && "data" in json) {
    // The server is ours and shares these types, so the shape of `data` is not checked again.
    return json as ApiSuccess<T>;
  }
  throw toRequestError(response.status, json, response.headers.get("Retry-After"));
}

let renewing: Promise<AuthResult | null> | null = null;

/** Null when the session is over. Requests that fail together share one renewal. */
export function renewSession(): Promise<AuthResult | null> {
  renewing ??= send<AuthResult>("/auth/refresh", { method: "POST" })
    .then(({ data }) => data)
    .catch((error: unknown) => {
      if (error instanceof ApiRequestError && (error.status === 401 || error.status === 403)) {
        return null;
      }
      throw error;
    })
    .finally(() => {
      renewing = null;
    });
  return renewing;
}

/** The access cookie ended, or the browser already dropped it. */
const needsRenewal = (error: unknown) =>
  error instanceof ApiRequestError &&
  (error.code === "UNAUTHENTICATED" || error.code === "SESSION_EXPIRED");

/** Every call of the panels to /api/v1. The access cookie lasts 15 minutes and is renewed here. */
export async function apiPage<T>(
  path: string,
  options: RequestOptions = {},
): Promise<ApiSuccess<T>> {
  try {
    return await send<T>(path, options);
  } catch (error) {
    if (!needsRenewal(error) || path.startsWith("/auth/login")) throw handled(error);
    if (!(await renewSession())) throw handled(error);
    return send<T>(path, options).catch((again: unknown) => {
      throw handled(again);
    });
  }
}

export const api = async <T>(path: string, options?: RequestOptions): Promise<T> =>
  (await apiPage<T>(path, options)).data;

type SessionEvent = "signed-out" | "password-change";
let onSession: ((event: SessionEvent) => void) | null = null;

/** The panel's frame decides where to go; pages do not handle these two themselves. */
export function listenToSession(listener: (event: SessionEvent) => void): () => void {
  onSession = listener;
  return () => {
    if (onSession === listener) onSession = null;
  };
}

function handled(error: unknown): unknown {
  if (needsRenewal(error)) onSession?.("signed-out");
  if (error instanceof ApiRequestError && error.code === "PASSWORD_CHANGE_REQUIRED") {
    onSession?.("password-change");
  }
  return error;
}
