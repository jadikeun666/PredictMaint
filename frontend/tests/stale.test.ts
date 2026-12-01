import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isStale } from "../src/lib/format";
import { throttleTrailing } from "../src/lib/throttle";

describe("isStale", () => {
  const now = Date.parse("2026-11-18T12:00:00Z");
  it("lebih dari 1 jam = basi", () => expect(isStale("2026-11-18T10:59:59Z", now)).toBe(true));
  it("tepat 1 jam atau kurang = tidak basi", () => {
    expect(isStale("2026-11-18T11:00:00Z", now)).toBe(false);
    expect(isStale("2026-11-18T11:30:00Z", now)).toBe(false);
  });
});

describe("throttleTrailing", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  it("rentetan panggilan dalam jendela hanya memicu satu eksekusi di ujung", () => {
    const fn = vi.fn(); const t = throttleTrailing(fn, 2000);
    t.call(); vi.advanceTimersByTime(500); t.call(); vi.advanceTimersByTime(500); t.call();
    vi.advanceTimersByTime(999); expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1); expect(fn).toHaveBeenCalledOnce();
  });
  it("panggilan sesudah eksekusi memulai jendela baru", () => {
    const fn = vi.fn(); const t = throttleTrailing(fn, 2000);
    t.call(); vi.advanceTimersByTime(2000); t.call(); vi.advanceTimersByTime(2000);
    expect(fn).toHaveBeenCalledTimes(2);
  });
  it("cancel membatalkan eksekusi yang tertunda", () => {
    const fn = vi.fn(); const t = throttleTrailing(fn, 2000);
    t.call(); t.cancel(); vi.advanceTimersByTime(5000);
    expect(fn).not.toHaveBeenCalled();
  });
});
