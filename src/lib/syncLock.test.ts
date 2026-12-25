import { describe, it, expect, vi, afterEach } from "vitest";
import { createInFlightGuard } from "./syncLock";
import { generateOfflineId, normalizePendingId } from "./offline";

describe("createInFlightGuard", () => {
  it("lets only one of several overlapping triggers run", async () => {
    const guard = createInFlightGuard();
    let runs = 0;
    let finish!: () => void;
    const work = () =>
      new Promise<string>((resolve) => {
        runs++;
        finish = () => resolve("done");
      });

    // Auto-sync, timer, tab focus and a manual tap all fire in the same tick
    const results = [guard.run(work), guard.run(work), guard.run(work), guard.run(work)];
    expect(runs).toBe(1);
    expect(guard.isLocked()).toBe(true);

    finish();
    expect(await Promise.all(results)).toEqual(["done", undefined, undefined, undefined]);
    expect(guard.isLocked()).toBe(false);
  });

  it("takes the lock synchronously", () => {
    const guard = createInFlightGuard();
    expect(guard.tryAcquire()).toBe(true);
    expect(guard.tryAcquire()).toBe(false);
    guard.release();
    expect(guard.tryAcquire()).toBe(true);
  });

  it("releases the lock when the work throws, so the next trigger can run", async () => {
    const guard = createInFlightGuard();
    await expect(guard.run(async () => { throw new Error("boom"); })).rejects.toThrow("boom");
    expect(guard.isLocked()).toBe(false);
    expect(await guard.run(async () => "second")).toBe("second");
  });
});

describe("generateOfflineId", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("never repeats, even for ids generated in the same millisecond", () => {
    vi.spyOn(Date, "now").mockReturnValue(1_700_000_000_000);
    const ids = new Set(Array.from({ length: 5000 }, () => generateOfflineId()));
    expect(ids.size).toBe(5000);
  });

  it("returns a UUID string when crypto.randomUUID is available", () => {
    expect(generateOfflineId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  });

  it("falls back to getRandomValues when randomUUID is missing", () => {
    const real = globalThis.crypto;
    vi.stubGlobal("crypto", { getRandomValues: (arr: any) => real.getRandomValues(arr) });
    const ids = new Set(Array.from({ length: 1000 }, () => generateOfflineId()));
    expect(ids.size).toBe(1000);
    expect([...ids][0]).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it("still returns unique ids when crypto is unavailable", () => {
    vi.stubGlobal("crypto", undefined);
    vi.spyOn(Date, "now").mockReturnValue(1_700_000_000_000);
    const ids = new Set(Array.from({ length: 1000 }, () => generateOfflineId()));
    expect(ids.size).toBe(1000);
  });
});

describe("normalizePendingId", () => {
  it("converts only pure-digit legacy ids to numbers", () => {
    expect(normalizePendingId("1700000000123")).toBe(1700000000123);
    expect(normalizePendingId(1700000000123)).toBe(1700000000123);
  });

  it("leaves UUID ids untouched, including ones that start with digits", () => {
    expect(normalizePendingId("123e4567-e89b-42d3-a456-426614174000")).toBe("123e4567-e89b-42d3-a456-426614174000");
    expect(normalizePendingId("9f8b7c6d-1234-4abc-8def-0123456789ab")).toBe("9f8b7c6d-1234-4abc-8def-0123456789ab");
  });
});
