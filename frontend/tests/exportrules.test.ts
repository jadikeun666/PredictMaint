import { describe, expect, it } from "vitest";
import { canRequestExport } from "../src/auth/permissions";
import { rangeIso } from "../src/lib/gantt";
import { buildExportBody, needsPolling, type ExportForm } from "../src/lib/exports";

const form = (o: Partial<ExportForm> = {}): ExportForm => ({ type: "DIAGNOSTIC_PDF", start: "2026-11-01", end: "2026-11-05", bearing: "b1", machines: [], bearings: [], ...o });
const R = rangeIso("2026-11-01", "2026-11-05");

describe("buildExportBody", () => {
  it("PDF: hanya bearing_id, start, end (backend menolak parameter tak dikenal), abaikan filter Excel", () => {
    expect(buildExportBody(form({ machines: ["m1"], bearings: ["b2"] }))).toEqual({ body: { export_type: "DIAGNOSTIC_PDF", params: { bearing_id: "b1", start: R.start, end: R.end } } });
  });
  it("PDF tanpa bearing ditolak", () => expect(buildExportBody(form({ bearing: "" }))).toEqual({ error: "Pilih bearing." }));
  it("Excel tanpa filter: hanya start dan end", () => {
    expect(buildExportBody(form({ type: "HISTORY_EXCEL", bearing: "" }))).toEqual({ body: { export_type: "HISTORY_EXCEL", params: { start: R.start, end: R.end } } });
  });
  it("Excel dengan filter menyertakan daftar yang tidak kosong saja", () => {
    expect(buildExportBody(form({ type: "HISTORY_EXCEL", machines: ["m1"] }))).toEqual({ body: { export_type: "HISTORY_EXCEL", params: { start: R.start, end: R.end, machine_ids: ["m1"] } } });
    expect(buildExportBody(form({ type: "HISTORY_EXCEL", bearings: ["b1", "b2"] }))).toEqual({ body: { export_type: "HISTORY_EXCEL", params: { start: R.start, end: R.end, bearing_ids: ["b1", "b2"] } } });
  });
  it("tanggal akhir inklusif: akhir API = awal hari berikutnya; satu hari tetap sah", () => {
    const one = buildExportBody(form({ start: "2026-11-05", end: "2026-11-05" }));
    expect("body" in one && Date.parse(String(one.body.params.end)) > Date.parse(String(one.body.params.start))).toBe(true);
  });
  it("tanggal kosong atau terbalik ditolak", () => {
    expect(buildExportBody(form({ start: "" }))).toEqual({ error: "Tanggal wajib diisi." });
    expect(buildExportBody(form({ start: "2026-11-06" }))).toEqual({ error: "Tanggal mulai harus sebelum atau sama dengan tanggal akhir." });
  });
});
describe("needsPolling dan izin", () => {
  it("polling hanya saat ada PENDING atau RUNNING", () => {
    expect(needsPolling(["COMPLETED", "FAILED"])).toBe(false);
    expect(needsPolling([])).toBe(false);
    expect(needsPolling(["COMPLETED", "PENDING"])).toBe(true);
    expect(needsPolling(["RUNNING"])).toBe(true);
  });
  it.each([["ADMIN", true], ["ENGINEER", true], ["TECHNICIAN", false], ["VIEWER", false]] as const)("%s meminta ekspor: %s", (r, ok) => expect(canRequestExport(r)).toBe(ok));
});
