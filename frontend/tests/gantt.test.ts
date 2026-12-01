import { describe, expect, it } from "vitest";
import { assignLanes, barGeometry, fromLocalInput, rangeIso, ticks, toLocalInput } from "../src/lib/gantt";

const H = 3_600_000, D = 24 * H;
describe("barGeometry", () => {
  it("bar di dalam rentang", () => {
    expect(barGeometry(25 * H, 50 * H, 0, 100 * H)).toEqual({ left: 25, width: 25, clipStart: false, clipEnd: false });
  });
  it("bar yang melewati batas terpotong dan ditandai", () => {
    expect(barGeometry(-10 * H, 20 * H, 0, 100 * H)).toMatchObject({ left: 0, width: 20, clipStart: true, clipEnd: false });
    expect(barGeometry(90 * H, 200 * H, 0, 100 * H)).toMatchObject({ left: 90, width: 10, clipStart: false, clipEnd: true });
  });
  it("di luar rentang = null; terlalu pendek tetap terlihat", () => {
    expect(barGeometry(100 * H, 120 * H, 0, 100 * H)).toBeNull();
    expect(barGeometry(-20 * H, 0, 0, 100 * H)).toBeNull();
    expect(barGeometry(10 * H, 10 * H + 1, 0, 1000 * H)!.width).toBeGreaterThanOrEqual(0.4);
  });
});
describe("assignLanes (bar menempel bukan konflik, sesuai gantt.md section 4)", () => {
  it("menempel memakai lajur yang sama", () => expect(assignLanes([{ start: 0, end: 4 }, { start: 4, end: 8 }])).toEqual([0, 0]));
  it("beririsan dipisah ke lajur berbeda", () => expect(assignLanes([{ start: 0, end: 4 }, { start: 2, end: 6 }, { start: 3, end: 5 }])).toEqual([0, 1, 2]));
  it("lajur dipakai ulang setelah kosong; hasil mengikuti urutan input", () => {
    expect(assignLanes([{ start: 5, end: 9 }, { start: 0, end: 4 }, { start: 2, end: 6 }])).toEqual([0, 0, 1]);
  });
});
describe("ticks", () => {
  it("menaik, di dalam rentang, dan tidak melebihi batas", () => {
    const rs = Date.parse("2026-11-19T00:00:00Z"), re = rs + 14 * D;
    const t = ticks(rs, re, 8);
    expect(t.length).toBeGreaterThan(0); expect(t.length).toBeLessThanOrEqual(8);
    expect([...t].sort((a, b) => a - b)).toEqual(t);
    expect(t.every((x) => x >= rs && x < re)).toBe(true);
  });
});
describe("input tanggal lokal", () => {
  it("bolak-balik ISO <-> datetime-local tidak mengubah menit (bebas zona waktu)", () => {
    for (const iso of ["2026-10-29T01:04:00.000Z", "2026-11-19T23:59:00.000Z"]) expect(fromLocalInput(toLocalInput(iso))).toBe(iso);
  });
  it("rentang tanggal inklusif menjadi [awal hari, awal hari berikutnya)", () => {
    const r = rangeIso("2026-11-19", "2026-11-19");
    const span = Date.parse(r.end) - Date.parse(r.start);
    expect(span).toBeGreaterThanOrEqual(23 * H); expect(span).toBeLessThanOrEqual(25 * H);
  });
});
