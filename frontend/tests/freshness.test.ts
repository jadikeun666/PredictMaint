import { describe, expect, it } from "vitest";
import { newestIso, relativeAge } from "../src/lib/format";

const now = Date.parse("2026-11-20T12:00:00Z");
describe("relativeAge", () => {
  it.each([
    ["2026-11-20T11:59:30Z", "baru saja"],
    ["2026-11-20T12:05:00Z", "baru saja"], // jam server mendahului jam klien: tidak boleh bernilai negatif
    ["2026-11-20T11:55:00Z", "5 menit lalu"],
    ["2026-11-20T11:01:00Z", "59 menit lalu"],
    ["2026-11-20T11:00:00Z", "1 jam lalu"],
    ["2026-11-19T12:01:00Z", "23 jam lalu"],
    ["2026-11-19T12:00:00Z", "1 hari lalu"],
    ["2026-11-10T08:41:00Z", "10 hari lalu"],
  ])("%s -> %s", (iso, out) => expect(relativeAge(iso, now)).toBe(out));
});
describe("newestIso", () => {
  it("mengambil yang terbaru, mengabaikan null dan undefined", () => {
    expect(newestIso(["2026-11-10T01:00:00Z", null, "2026-11-12T00:00:00Z", undefined])).toBe("2026-11-12T00:00:00Z");
  });
  it("kosong atau semuanya null -> null", () => {
    expect(newestIso([])).toBeNull();
    expect(newestIso([null, undefined])).toBeNull();
  });
});
