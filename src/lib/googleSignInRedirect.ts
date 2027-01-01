/**
 * Where a coach goes after Google sign-in.
 *
 * Google sign-in always returns to the homepage, so the destination is checked
 * and remembered before leaving. Whichever page sees the signed-in coach first
 * uses it once and removes it.
 */

export const DEFAULT_APP_PATH = "/app";
/** Written by the invite page, and also used by email sign-in. */
export const REDIRECT_AFTER_LOGIN_KEY = "redirectAfterLogin";
export const PENDING_GOOGLE_SIGN_IN_KEY = "fluxpolo_pending_google_sign_in";
export const PENDING_GOOGLE_SIGN_IN_MAX_AGE_MS = 15 * 60 * 1000;

/** Route state set when a signed-out visitor is sent from an app page to sign in. */
export interface SignInRouteState {
  googleReturnTo?: string;
}

function hasControlCharacter(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code < 0x20 || (code >= 0x7f && code <= 0x9f)) return true;
  }
  return false;
}

/** The path and query of a safe page inside the app, or null. Any hash is dropped. */
export function safeAppPath(value: unknown): string | null {
  if (typeof value !== "string" || !/^\/app(?:$|[/?])/.test(value)) return null;
  if (value.includes("\\") || hasControlCharacter(value)) return null;

  const rawPath = value.split(/[?#]/)[0];
  let url: URL;
  let path: string;
  try {
    url = new URL(value, "https://app.invalid");
    path = decodeURIComponent(url.pathname);
  } catch {
    return null;
  }
  // A changed path means it held "." or ".." steps that could leave /app.
  if (url.origin !== "https://app.invalid" || url.pathname !== rawPath) return null;
  if (path.includes("\\") || path.includes("//") || hasControlCharacter(path)) return null;
  // The router ignores case, so the sign-in page must be recognized in any case.
  if (/^\/app\/auth(?:$|\/)/i.test(path)) return null;
  return url.pathname + url.search;
}

// Storage can be blocked by the browser; sign-in must still work then.
function readKey(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function removeKey(key: string): void {
  try {
    sessionStorage.removeItem(key);
  } catch {
    // ignore storage errors
  }
}

/** Remember the destination before leaving for Google. An invite link comes first. */
export function startPendingGoogleSignIn(returnTo?: unknown, now = Date.now()): string {
  const destination =
    safeAppPath(readKey(REDIRECT_AFTER_LOGIN_KEY)) ?? safeAppPath(returnTo) ?? DEFAULT_APP_PATH;
  try {
    sessionStorage.setItem(PENDING_GOOGLE_SIGN_IN_KEY, JSON.stringify({ destination, startedAt: now }));
  } catch {
    // ignore storage errors
  }
  return destination;
}

/** The destination of a Google sign-in still in progress, or null. */
export function readPendingGoogleSignIn(now = Date.now()): string | null {
  const raw = readKey(PENDING_GOOGLE_SIGN_IN_KEY);
  if (!raw) return null;
  try {
    const pending = JSON.parse(raw);
    const age = now - pending?.startedAt;
    if (typeof pending?.startedAt !== "number" || !(age >= 0 && age < PENDING_GOOGLE_SIGN_IN_MAX_AGE_MS)) {
      return null;
    }
    return safeAppPath(pending.destination) ?? DEFAULT_APP_PATH;
  } catch {
    return null;
  }
}

export function clearPendingGoogleSignIn(): void {
  removeKey(PENDING_GOOGLE_SIGN_IN_KEY);
}

/** Use the pending destination once. Returns null, and leaves the invite path alone, when there is none. */
export function consumePendingGoogleSignIn(now = Date.now()): string | null {
  const destination = readPendingGoogleSignIn(now);
  clearPendingGoogleSignIn();
  if (destination) removeKey(REDIRECT_AFTER_LOGIN_KEY);
  return destination;
}
