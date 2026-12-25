import { describe, expect, it } from "vitest";
import {
  bearerToken,
  buildInviteLink,
  clientIp,
  escapeHtml,
  extractInvitationId,
  resolveInvitationId,
  safeEqual,
  stripLineBreaks,
} from "../../supabase/functions/_shared/securityHelpers";

const ID = "3f2b8c1e-9a4d-4e7b-8c6f-1a2b3c4d5e6f";

describe("escapeHtml", () => {
  it("escapes &, <, >, double and single quotes", () => {
    expect(escapeHtml(`<a href="x" title='y'>Tom & Jerry</a>`)).toBe(
      "&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;Tom &amp; Jerry&lt;/a&gt;",
    );
  });

  it("turns missing values into an empty string", () => {
    expect(escapeHtml(null)).toBe("");
    expect(escapeHtml(undefined)).toBe("");
  });
});

describe("stripLineBreaks", () => {
  it("removes CR and LF so a team name cannot add email headers", () => {
    expect(stripLineBreaks("Sharks\r\nBcc: evil@example.com")).toBe("Sharks Bcc: evil@example.com");
  });
});

describe("extractInvitationId", () => {
  it("reads the id after /accept-invite/", () => {
    expect(extractInvitationId(`https://fluxpolo.com/app/accept-invite/${ID}`)).toBe(ID);
    expect(extractInvitationId(`https://old.example.app/app/accept-invite/${ID.toUpperCase()}?x=1`)).toBe(ID);
  });

  it("rejects links without a valid id", () => {
    expect(extractInvitationId("https://fluxpolo.com/app/accept-invite/not-an-id")).toBeNull();
    expect(extractInvitationId(`https://fluxpolo.com/app/${ID}`)).toBeNull();
    expect(extractInvitationId(`https://fluxpolo.com/app/accept-invite/${ID}abc`)).toBeNull();
    expect(extractInvitationId(undefined)).toBeNull();
  });
});

describe("resolveInvitationId", () => {
  it("uses invitationId from the new body", () => {
    expect(resolveInvitationId({ invitationId: ID })).toBe(ID);
  });

  it("falls back to the link in the old body", () => {
    expect(
      resolveInvitationId({
        email: "a@example.com",
        teamName: "Sharks",
        inviteLink: `https://fluxpolo.com/app/accept-invite/${ID}`,
      }),
    ).toBe(ID);
  });

  it("returns null when there is no valid id", () => {
    expect(resolveInvitationId({ invitationId: "1; drop table" })).toBeNull();
    expect(resolveInvitationId({ email: "a@example.com" })).toBeNull();
    expect(resolveInvitationId(null)).toBeNull();
  });
});

describe("buildInviteLink", () => {
  it("always points at fluxpolo.com", () => {
    expect(buildInviteLink(ID)).toBe(`https://fluxpolo.com/app/accept-invite/${ID}`);
  });
});

describe("bearerToken and safeEqual", () => {
  it("reads the bearer token", () => {
    expect(bearerToken("Bearer abc.def")).toBe("abc.def");
    expect(bearerToken("Basic abc")).toBeNull();
    expect(bearerToken(null)).toBeNull();
  });

  it("matches only identical, non-empty strings", () => {
    expect(safeEqual("secret", "secret")).toBe(true);
    expect(safeEqual("secret", "secreT")).toBe(false);
    expect(safeEqual("secret", "secret1")).toBe(false);
    expect(safeEqual("", "")).toBe(false);
    expect(safeEqual(null, undefined)).toBe(false);
  });
});

describe("clientIp", () => {
  it("prefers the first x-forwarded-for value, then cf-connecting-ip", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "1.2.3.4, 5.6.7.8", "cf-connecting-ip": "9.9.9.9" }))).toBe("1.2.3.4");
    expect(clientIp(new Headers({ "cf-connecting-ip": "9.9.9.9" }))).toBe("9.9.9.9");
    expect(clientIp(new Headers())).toBeNull();
  });
});
