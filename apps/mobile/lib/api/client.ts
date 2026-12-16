import {
  APP_VERSION_HEADER,
  DEVICE_ID_HEADER,
  ERRORS,
  IDEMPOTENCY_KEY_HEADER,
  isErrorCode,
  type ApiSuccess,
  type AuthResult,
  type AuthTokens,
  type ErrorCode,
} from "@wafferli/shared";

const TIMEOUT_MS = 15_000;

/** Codes that only exist on the phone, for when there is no answer from the server. */
const CLIENT_ERRORS = {
  NETWORK_ERROR: "ما في اتصال بالإنترنت",
  TIMEOUT: "النت بطيء، جرّب مرة تانية",
} as const;

export class ApiRequestError extends Error {
  constructor(
    readonly code: ErrorCode | keyof typeof CLIENT_ERRORS,
    /** Arabic, ready to show. */
    message: string,
    /** 0 when the server did not answer. */
    readonly status: number,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "ApiRequestError";
  }
}

export interface TokenStore {
  get(): Promise<AuthTokens | null>;
  set(tokens: AuthTokens): Promise<void>;
  clear(): Promise<void>;
}

export interface ApiClientOptions {
  /** Origin without a trailing slash. */
  baseUrl: string;
  appVersion: string;
  deviceId: string | null;
  tokens: TokenStore;
  /** The server answered 426: this version may not be used any more. */
  onUpdateRequired: () => void;
  /** The session ended and cannot be renewed. Tokens are already cleared. */
  onSignedOut: () => void;
  fetch?: typeof fetch;
}

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  /** Required by POST /me/orders. Reuse the same key when the customer tries again. */
  idempotencyKey?: string;
}

export type ApiClient = ReturnType<typeof createApiClient>;

export function createApiClient(options: ApiClientOptions) {
  const { baseUrl, tokens, onUpdateRequired, onSignedOut } = options;
  let refreshing: Promise<AuthTokens | null> | null = null;

  async function send<T>(
    path: string,
    { method = "GET", body, idempotencyKey }: RequestOptions,
    accessToken?: string,
  ): Promise<ApiSuccess<T>> {
    const headers: Record<string, string> = {
      Accept: "application/json",
      [APP_VERSION_HEADER]: options.appVersion,
    };
    if (options.deviceId) headers[DEVICE_ID_HEADER] = options.deviceId;
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (idempotencyKey) headers[IDEMPOTENCY_KEY_HEADER] = idempotencyKey;
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let status: number;
    let text: string;
    try {
      const response = await (options.fetch ?? fetch)(`${baseUrl}/api/v1${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
        // Tokens travel in headers. Without this, Android would also keep cookies.
        credentials: "omit",
      });
      status = response.status;
      text = await response.text();
    } catch {
      const code = controller.signal.aborted ? "TIMEOUT" : "NETWORK_ERROR";
      throw new ApiRequestError(code, CLIENT_ERRORS[code], 0);
    } finally {
      clearTimeout(timer);
    }

    const json = parseJson(text);
    if (status >= 200 && status < 300 && json && "data" in json) {
      // The server is ours and shares these types, so the shape of `data` is not checked again.
      return json as unknown as ApiSuccess<T>;
    }
    if (status === 426) onUpdateRequired();
    throw toRequestError(status, json);
  }

  /** Null when the session is over. Throws when the server could not be asked. */
  async function refresh(used: AuthTokens): Promise<AuthTokens | null> {
    try {
      const { data } = await send<AuthResult>("/auth/refresh", {
        method: "POST",
        body: { refreshToken: used.refreshToken },
      });
      if (!data.tokens) throw new Error("The refresh answer has no tokens");
      // Signed out, or in as somebody else, while waiting: do not bring this session back.
      if ((await tokens.get())?.refreshToken !== used.refreshToken) return null;
      await tokens.set(data.tokens);
      return data.tokens;
    } catch (error) {
      const refused =
        error instanceof ApiRequestError && (error.status === 401 || error.status === 403);
      if (!refused) throw error;
      if ((await tokens.get())?.refreshToken === used.refreshToken) {
        await tokens.clear();
        onSignedOut();
      }
      return null;
    }
  }

  /**
   * A refresh token works only once, so requests that fail together must share
   * one refresh. A second one would look like theft and end the session.
   */
  async function renew(failed: AuthTokens): Promise<AuthTokens | null> {
    if (refreshing) return refreshing;
    const current = await tokens.get();
    if (!current) return null;
    // Another request has already renewed them.
    if (current.accessToken !== failed.accessToken) return current;
    refreshing ??= refresh(current).finally(() => {
      refreshing = null;
    });
    return refreshing;
  }

  /** Signs the request when there is a session, and renews the session once if needed. */
  async function request<T>(
    path: string,
    requestOptions: RequestOptions = {},
  ): Promise<ApiSuccess<T>> {
    const session = await tokens.get();
    try {
      return await send<T>(path, requestOptions, session?.accessToken);
    } catch (error) {
      if (!session || !(error instanceof ApiRequestError) || error.status !== 401) throw error;
      const renewed = await renew(session);
      if (!renewed) throw error;
      return send<T>(path, requestOptions, renewed.accessToken);
    }
  }

  return {
    request,
    /** For sign-in, register and sign-out: no session attached, 401 is a plain error. */
    requestWithoutSession: <T>(path: string, requestOptions: RequestOptions = {}) =>
      send<T>(path, requestOptions),
  };
}

function parseJson(text: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** Unknown codes come from a newer server; its message is still usable. */
function toRequestError(status: number, json: Record<string, unknown> | null): ApiRequestError {
  const error = (json?.error ?? {}) as {
    code?: unknown;
    message?: unknown;
    details?: Record<string, unknown>;
  };
  const code = isErrorCode(error.code) ? error.code : "INTERNAL_ERROR";
  const message = typeof error.message === "string" ? error.message : ERRORS[code].message;
  return new ApiRequestError(code, message, status, error.details);
}
