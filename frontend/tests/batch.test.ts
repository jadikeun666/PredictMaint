import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { batchTrailing } from "../src/lib/throttle";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("batchTrailing", () => {
  it("mengumpulkan item unik dalam satu jendela dan memanggil flush sekali di ujung", () => {
    const flush = vi.fn(); const b = batchTrailing<string>(flush, 2000);
    b.add("a"); vi.advanceTimersByTime(500); b.add("b"); b.add("a");
    vi.advanceTimersByTime(1499); expect(flush).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(flush).toHaveBeenCalledOnce();
    expect(flush).toHaveBeenCalledWith(["a", "b"]);
  });
  it("jendela berikutnya tidak membawa item lama", () => {
    const flush = vi.fn(); const b = batchTrailing<string>(flush, 2000);
    b.add("a"); vi.advanceTimersByTime(2000); b.add("b"); vi.advanceTimersByTime(2000);
    expect(flush).toHaveBeenNthCalledWith(1, ["a"]);
    expect(flush).toHaveBeenNthCalledWith(2, ["b"]);
  });
  it("cancel membuang item yang tertunda", () => {
    const flush = vi.fn(); const b = batchTrailing<string>(flush, 2000);
    b.add("a"); b.cancel(); vi.advanceTimersByTime(5000);
    expect(flush).not.toHaveBeenCalled();
  });
});
