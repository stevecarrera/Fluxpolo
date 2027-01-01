import { describe, expect, it } from "vitest";
import { parseLocalDate } from "./dateUtils";

describe("parseLocalDate", () => {
  it("keeps date-only values on the same local calendar date in every timezone", () => {
    const originalTimezone = process.env.TZ;

    try {
      for (const timezone of ["UTC", "America/Los_Angeles", "Pacific/Kiritimati"]) {
        process.env.TZ = timezone;
        const parsed = parseLocalDate("2027-01-01");
        expect(parsed.getFullYear()).toBe(2027);
        expect(parsed.getMonth()).toBe(0);
        expect(parsed.getDate()).toBe(1);
      }
    } finally {
      if (originalTimezone === undefined) delete process.env.TZ;
      else process.env.TZ = originalTimezone;
    }
  });

  it("handles full ISO timestamps with the native Date parser", () => {
    const value = "2027-01-01T18:30:00.000Z";
    expect(parseLocalDate(value).toISOString()).toBe(value);
  });
});
