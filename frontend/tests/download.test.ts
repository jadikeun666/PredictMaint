import { afterEach, describe, expect, it, vi } from "vitest";
import { saveBlob } from "../src/lib/download";

const orig = { c: URL.createObjectURL, r: URL.revokeObjectURL };
afterEach(() => { Object.assign(URL, { createObjectURL: orig.c, revokeObjectURL: orig.r }); vi.restoreAllMocks(); vi.useRealTimers(); });

describe("saveBlob", () => {
  it("membuat anchor download bernama, mengkliknya, membersihkannya, lalu mencabut URL", () => {
    vi.useFakeTimers();
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: vi.fn(() => "blob:x"), revokeObjectURL: revoke });
    let seen: { href: string; download: string } | null = null;
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { seen = { href: this.href, download: this.download }; });
    saveBlob(new Blob(["PK"]), "a.xlsx");
    expect(seen).toEqual({ href: "blob:x", download: "a.xlsx" });
    expect(document.querySelector("a[download]")).toBeNull();
    expect(revoke).not.toHaveBeenCalled();
    vi.advanceTimersByTime(10_000);
    expect(revoke).toHaveBeenCalledWith("blob:x");
  });
});
