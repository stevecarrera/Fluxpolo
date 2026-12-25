export const STORAGE_KEY = "fluxpolo_x_follow_unlocked";
export const X_HANDLE = "stevecarrera";
export const FOLLOW_URL = "https://x.com/intent/follow?screen_name=stevecarrera";

type GateInput = {
  search: string;
  referrer: string;
  storage?: Pick<Storage, "getItem">;
};

export function shouldShowXFollowGate({ search, referrer, storage }: GateInput): boolean {
  try {
    if (storage?.getItem(STORAGE_KEY) === "1") return false;
  } catch {
    // Storage may be blocked in private browsing. The gate still works for this visit.
  }
  if (new URLSearchParams(search).get("ref")?.toLowerCase() === "x") return true;
  try {
    const host = new URL(referrer).hostname.toLowerCase();
    return host === "t.co" || host === "x.com" || host === "twitter.com" ||
      host.endsWith(".x.com") || host.endsWith(".twitter.com");
  } catch {
    return false;
  }
}