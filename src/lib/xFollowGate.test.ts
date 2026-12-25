import { describe, expect, it, vi } from "vitest";
import { shouldShowXFollowGate, STORAGE_KEY } from "./xFollowGate";

const check = (search = "", referrer = "", flag: string | null = null) =>
  shouldShowXFollowGate({ search, referrer, storage: { getItem: () => flag } });

describe("shouldShowXFollowGate", () => {
  it("never gates a direct visitor", () => expect(check()).toBe(false));
  it.each(["?ref=x", "?ref=X"])("gates %s", (search) => expect(check(search)).toBe(true));
  it("ignores other referrals", () => expect(check("?ref=other")).toBe(false));
  it.each([
    "https://t.co/abc", "https://x.com/", "https://www.x.com/",
    "https://twitter.com/", "https://www.twitter.com/", "https://mobile.twitter.com/",
    "https://mobile.x.com/",
  ])("gates X referrer %s", (referrer) => expect(check("", referrer)).toBe(true));
  it.each(["https://notx.com/", "https://x.com.evil.com/", "https://example.com/", "https://nottwitter.com/", "https://twitter.com.evil.com/"])(
    "rejects lookalike %s", (referrer) => expect(check("", referrer)).toBe(false),
  );
  it.each(["?ref=x", ""])("unlocked visitors stay unlocked with %s", (search) => {
    const getItem = vi.fn(() => "1");
    expect(shouldShowXFollowGate({ search, referrer: "https://x.com/", storage: { getItem } })).toBe(false);
    expect(getItem).toHaveBeenCalledWith(STORAGE_KEY);
  });
  it.each(["", "not a URL", "https://", "/relative"])("does not throw for malformed referrer %s", (referrer) => {
    expect(() => check("", referrer)).not.toThrow();
    expect(check("", referrer)).toBe(false);
  });
  it("still decides safely if storage is blocked", () => {
    const storage = { getItem: () => { throw new Error("Blocked"); } };
    expect(shouldShowXFollowGate({ search: "?ref=x", referrer: "", storage })).toBe(true);
    expect(shouldShowXFollowGate({ search: "", referrer: "", storage })).toBe(false);
  });
});