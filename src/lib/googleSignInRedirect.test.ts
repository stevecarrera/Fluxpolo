import { beforeEach, describe, expect, it } from "vitest";
import {
  PENDING_GOOGLE_SIGN_IN_KEY,
  PENDING_GOOGLE_SIGN_IN_MAX_AGE_MS,
  REDIRECT_AFTER_LOGIN_KEY,
  clearPendingGoogleSignIn,
  consumePendingGoogleSignIn,
  readPendingGoogleSignIn,
  safeAppPath,
  startPendingGoogleSignIn,
} from "./googleSignInRedirect";

const NOW = 1_800_000_000_000;
beforeEach(() => sessionStorage.clear());

describe("safeAppPath", () => {
  it.each([
    "/app", "/app/", "/app?tab=log", "/app/stats", "/app/stats?game=1&x=a%20b",
    "/app/accept-invite/3f1c", "/app/authors",
  ])("allows %s", (path) => expect(safeAppPath(path)).toBe(path));

  it("drops a hash from an allowed path", () => {
    expect(safeAppPath("/app/stats?game=1#access_token=abc")).toBe("/app/stats?game=1");
  });

  it.each([
    "", "/", "app", "/apple", "/application/x", "/learn", "/app#x",
    "https://evil.com/app", "//evil.com/app", "/\\evil.com", "/app\\evil", "/app/\\evil.com", "/app/%5Cevil",
    "javascript:alert(1)", " /app", "/app//evil.com",
    "/app/\nstats", "/app/\tstats", "/app/\u0000", "/app/\u007f", "/app\n", "/app/%0Astats",
    "/app/../learn", "/app/%2e%2e/learn", "/app/x/../auth", "/app/%zz",
    "/app/auth", "/app/auth/", "/app/auth?tab=signup", "/app/auth#x", "/app/AUTH", "/app/%61uth",
    null, undefined, 5, {},
  ])("rejects %j", (path) => expect(safeAppPath(path)).toBeNull());
});

describe("pending Google sign-in", () => {
  it("goes to /app when nothing else was remembered", () => {
    startPendingGoogleSignIn(undefined, NOW);
    expect(consumePendingGoogleSignIn(NOW)).toBe("/app");
  });

  it("returns to the page the coach came from, once", () => {
    startPendingGoogleSignIn("/app/stats?game=1", NOW);
    expect(consumePendingGoogleSignIn(NOW + 1000)).toBe("/app/stats?game=1");
    expect(consumePendingGoogleSignIn(NOW + 1000)).toBeNull();
  });

  it("returns to an invite first and then forgets it", () => {
    sessionStorage.setItem(REDIRECT_AFTER_LOGIN_KEY, "/app/accept-invite/abc");
    startPendingGoogleSignIn("/app/stats", NOW);
    expect(consumePendingGoogleSignIn(NOW)).toBe("/app/accept-invite/abc");
    expect(sessionStorage.getItem(REDIRECT_AFTER_LOGIN_KEY)).toBeNull();
  });

  it("falls back to /app for unsafe remembered paths", () => {
    sessionStorage.setItem(REDIRECT_AFTER_LOGIN_KEY, "https://evil.com");
    startPendingGoogleSignIn("//evil.com", NOW);
    expect(consumePendingGoogleSignIn(NOW)).toBe("/app");
  });

  it("checks the stored destination again when it is used", () => {
    sessionStorage.setItem(
      PENDING_GOOGLE_SIGN_IN_KEY,
      JSON.stringify({ destination: "https://evil.com", startedAt: NOW }),
    );
    expect(consumePendingGoogleSignIn(NOW)).toBe("/app");
  });

  it("expires after 15 minutes", () => {
    startPendingGoogleSignIn("/app/stats", NOW);
    expect(readPendingGoogleSignIn(NOW + PENDING_GOOGLE_SIGN_IN_MAX_AGE_MS - 1)).toBe("/app/stats");
    expect(consumePendingGoogleSignIn(NOW + 15 * 60 * 1000)).toBeNull();
    expect(sessionStorage.getItem(PENDING_GOOGLE_SIGN_IN_KEY)).toBeNull();
  });

  it.each(["not json", "null", "{}", JSON.stringify({ destination: "/app", startedAt: NOW + 1 })])(
    "ignores an invalid marker: %s",
    (raw) => {
      sessionStorage.setItem(PENDING_GOOGLE_SIGN_IN_KEY, raw);
      expect(consumePendingGoogleSignIn(NOW)).toBeNull();
    },
  );

  it("keeps the invite path when a failed sign-in is cleared", () => {
    sessionStorage.setItem(REDIRECT_AFTER_LOGIN_KEY, "/app/accept-invite/abc");
    startPendingGoogleSignIn(undefined, NOW);
    clearPendingGoogleSignIn();
    expect(consumePendingGoogleSignIn(NOW)).toBeNull();
    expect(sessionStorage.getItem(REDIRECT_AFTER_LOGIN_KEY)).toBe("/app/accept-invite/abc");
  });
});
