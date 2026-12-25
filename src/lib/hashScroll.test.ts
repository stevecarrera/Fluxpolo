import { describe, expect, it } from "vitest";
import { hashTargetId } from "./hashScroll";

describe("hashTargetId", () => {
  it("reads a section id", () => {
    expect(hashTargetId("#features")).toBe("features");
    expect(hashTargetId("#program")).toBe("program");
  });
  it("ignores empty, sign-in and malformed hashes", () => {
    for (const hash of ["", "#", "#error=access_denied", "#access_token=abc&type=recovery", "#%E0%A4%A", "#a b"]) {
      expect(hashTargetId(hash)).toBeNull();
    }
  });
});
