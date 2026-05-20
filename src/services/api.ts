/**
 * Single fetch wrapper for all backend calls.
 *
 *  - Injects the access token from SecureStore on every request.
 *  - On 401, attempts ONE refresh-token rotation and retries the request.
 *  - Coalesces concurrent refreshes so 5 in-flight requests don't all POST
 *    /refresh-token in parallel (which would invalidate each other).
 *  - Auto-detects FormData and skips the JSON Content-Type header.
 *  - Surfaces backend error messages cleanly so the UI can toast them.
 *
 * Mirrors the AuthContext.authFetch logic from the web app.
 */
import * as SecureStore from "expo-secure-store";
import {
  ACCESS_TOKEN_KEY,
  REFRESH_TOKEN_KEY,
  USER_KEY,
  REFRESH_TOKEN_PATH,
  apiUrl,
} from "../config";

// ─── Token storage helpers ────────────────────────────────────────────────
async function getToken(key: string): Promise<string | null> {
  try { return await SecureStore.getItemAsync(key); }
  catch { return null; }
}
async function setToken(key: string, value: string): Promise<void> {
  try { await SecureStore.setItemAsync(key, value); }
  catch { /* SecureStore unavailable on some Android variants — silent fail */ }
}
async function deleteToken(key: string): Promise<void> {
  try { await SecureStore.deleteItemAsync(key); }
  catch { /* ignore */ }
}

export const tokenStore = {
  getAccessToken:  () => getToken(ACCESS_TOKEN_KEY),
  getRefreshToken: () => getToken(REFRESH_TOKEN_KEY),
  saveSession: async (accessToken: string, refreshToken: string, user: unknown) => {
    await setToken(ACCESS_TOKEN_KEY, accessToken);
    await setToken(REFRESH_TOKEN_KEY, refreshToken);
    await setToken(USER_KEY, JSON.stringify(user));
  },
  clearSession: async () => {
    await deleteToken(ACCESS_TOKEN_KEY);
    await deleteToken(REFRESH_TOKEN_KEY);
    await deleteToken(USER_KEY);
  },
  getUser: async () => {
    const raw = await getToken(USER_KEY);
    if (!raw) return null;
    try { return JSON.parse(raw); } catch { return null; }
  },
};

// ─── Refresh-token rotation ────────────────────────────────────────────────
let refreshInFlight: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = await tokenStore.getRefreshToken();
  if (!refreshToken) return null;

  try {
    const res = await fetch(apiUrl(REFRESH_TOKEN_PATH), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${refreshToken}`,
      },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) return null;

    // Backend now returns flat `{accessToken, refreshToken, ...}` (matches login).
    // We accept ApiResponse-wrapped shape too for resilience.
    const result = await res.json().catch(() => null);
    const payload = result?.accessToken ? result : result?.data;
    if (!payload?.accessToken) return null;

    await setToken(ACCESS_TOKEN_KEY, payload.accessToken);
    if (payload.refreshToken) await setToken(REFRESH_TOKEN_KEY, payload.refreshToken);
    return payload.accessToken as string;
  } catch {
    return null;
  }
}

// ─── Public API ─────────────────────────────────────────────────────────────
export class ApiError extends Error {
  status: number;
  body: any;
  constructor(message: string, status: number, body: any) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
  }
}

/** Callback invoked when refresh fails (i.e. user must re-login). The
 *  AuthProvider sets this to its `signOut` method. */
let onAuthLost: (() => void) | null = null;
export function setAuthLostHandler(cb: () => void) { onAuthLost = cb; }

interface ApiOptions extends Omit<RequestInit, "body"> {
  body?: unknown; // anything JSON-serializable, or FormData
  /** Pass false to skip auth (e.g. login/register). Default true. */
  auth?: boolean;
}

export async function api<T = unknown>(path: string, options: ApiOptions = {}): Promise<T> {
  const { body, auth = true, headers: customHeaders, ...rest } = options;
  const url = path.startsWith("http") ? path : apiUrl(path);

  const send = async (token: string | null): Promise<Response> => {
    const isFormData = body instanceof FormData;
    const finalHeaders: Record<string, string> = {
      ...(customHeaders as Record<string, string> | undefined),
      ...(!isFormData && body !== undefined && { "Content-Type": "application/json" }),
      ...(token && { Authorization: `Bearer ${token}` }),
    };
    return fetch(url, {
      ...rest,
      headers: finalHeaders,
      body: isFormData ? (body as FormData) : body !== undefined ? JSON.stringify(body) : undefined,
    });
  };

  const initialToken = auth ? await tokenStore.getAccessToken() : null;
  let response = await send(initialToken);

  // ── 401 → try ONE refresh then retry ──
  if (response.status === 401 && auth) {
    if (!refreshInFlight) {
      refreshInFlight = refreshAccessToken().finally(() => { refreshInFlight = null; });
    }
    const newToken = await refreshInFlight;
    if (!newToken) {
      // Hard logout — clear and bubble the original 401 up so the UI redirects.
      await tokenStore.clearSession();
      onAuthLost?.();
      throw new ApiError("Session expired. Please log in again.", 401, null);
    }
    response = await send(newToken);
    if (response.status === 401) {
      await tokenStore.clearSession();
      onAuthLost?.();
      throw new ApiError("Session expired. Please log in again.", 401, null);
    }
  }

  // ── Parse JSON body (tolerate empty) ──
  let parsed: any = null;
  try { parsed = await response.json(); } catch { /* non-JSON body */ }

  if (!response.ok) {
    const message =
      parsed?.message ||
      (response.status === 429 ? "Too many requests — slow down." :
       response.status >= 500 ? "Server error. Try again shortly." :
       `Request failed (${response.status})`);
    throw new ApiError(message, response.status, parsed);
  }

  // Backend wraps some responses as ApiResponse `{data, message, success}`.
  // Login/register/refresh-token use flat shape. We return whichever is
  // available so callers don't have to guess.
  if (parsed && typeof parsed === "object" && "data" in parsed && parsed.data !== undefined) {
    return parsed.data as T;
  }
  return parsed as T;
}
