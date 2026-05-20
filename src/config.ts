/**
 * Runtime configuration for the FleetOps mobile app.
 *
 * Override at build time via EAS / app.json `extra` field or via
 * `EXPO_PUBLIC_API_BASE_URL` env var. Anything prefixed EXPO_PUBLIC_ is
 * inlined into the JS bundle by Metro at bundle time.
 */
const fallbackProdUrl = "https://repair.handatransportation.com/api/v1";

export const API_BASE_URL: string =
  (process.env.EXPO_PUBLIC_API_BASE_URL as string | undefined) ?? fallbackProdUrl;

/** Build a full backend URL from a path like "/users/login". */
export const apiUrl = (path: string): string => {
  const base = API_BASE_URL.replace(/\/+$/, "");
  const suffix = path.startsWith("/") ? path : `/${path}`;
  return `${base}${suffix}`;
};

// ─── Auth ────────────────────────────────────────────────────────────────────
export const ACCESS_TOKEN_KEY = "fleetops.accessToken";
export const REFRESH_TOKEN_KEY = "fleetops.refreshToken";
export const USER_KEY = "fleetops.user";
/** Endpoint that exchanges a refresh token for a fresh access token. Matches
 *  the backend route at user.routes.js:191. */
export const REFRESH_TOKEN_PATH = "/users/refresh-token";

// ─── Geolocation ─────────────────────────────────────────────────────────────
/** Cold-GPS friendly default. */
export const GEO_TIMEOUT_MS = 25_000;
export const GEO_MAX_AGE_MS = 60_000;

// ─── Image upload ────────────────────────────────────────────────────────────
/** Mirror backend multer.middleware.js limits (40 MB / 20 files per request). */
export const MAX_PHOTO_BYTES = 40 * 1024 * 1024;
export const MAX_PHOTOS_PER_REQUEST = 20;

// ─── UI ──────────────────────────────────────────────────────────────────────
/** Show debug-only screens / dev logs when in development. */
export const IS_DEV: boolean = __DEV__;
