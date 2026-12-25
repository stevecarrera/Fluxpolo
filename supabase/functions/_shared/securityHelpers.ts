// Pure helpers for the email and internal-endpoint checks.
// No Deno APIs and no remote imports, so the edge functions and the Vitest suite can both import this file.

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** Escapes a value for use in HTML text or a quoted attribute. */
export function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]);
}

/** Removes line breaks so a value cannot add extra email headers through the subject. */
export function stripLineBreaks(value: unknown): string {
  return String(value ?? "").replace(/[\r\n]+/g, " ").trim();
}

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const UUID_RE = new RegExp(`^${UUID}$`, "i");
const INVITE_LINK_RE = new RegExp(`/accept-invite/(${UUID})(?:[/?#]|$)`, "i");

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

/** The invitation id in an invite link (the UUID after /accept-invite/), or null. */
export function extractInvitationId(inviteLink: unknown): string | null {
  if (typeof inviteLink !== "string") return null;
  const match = inviteLink.match(INVITE_LINK_RE);
  return match ? match[1].toLowerCase() : null;
}

/** The invitation id from the new body ({ invitationId }) or the old one ({ inviteLink }), or null. */
export function resolveInvitationId(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const { invitationId, inviteLink } = body as Record<string, unknown>;
  if (invitationId !== undefined && invitationId !== null) {
    return isUuid(invitationId) ? invitationId.toLowerCase() : null;
  }
  return extractInvitationId(inviteLink);
}

export function buildInviteLink(invitationId: string): string {
  return `https://fluxpolo.com/app/accept-invite/${invitationId}`;
}

/** The token of an "Authorization: Bearer <token>" header, or null. */
export function bearerToken(header: string | null | undefined): string | null {
  if (!header) return null;
  const match = header.match(/^Bearer\s+(\S+)\s*$/i);
  return match ? match[1] : null;
}

/** String comparison that takes the same time wherever the first difference is. */
export function safeEqual(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const enc = new TextEncoder();
  const x = enc.encode(a);
  const y = enc.encode(b);
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

/** The caller's IP: the first x-forwarded-for value, else cf-connecting-ip, else null. */
export function clientIp(headers: { get(name: string): string | null }): string | null {
  const forwarded = headers.get("x-forwarded-for");
  const first = forwarded?.split(",")[0]?.trim();
  if (first) return first;
  return headers.get("cf-connecting-ip")?.trim() || null;
}
