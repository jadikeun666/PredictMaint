import type { ExportJobExportType, ExportJobStatus } from "../generated/enums";
import { rangeIso } from "./gantt";

export const POLL_MS = 2000;
export const needsPolling = (statuses: readonly ExportJobStatus[]) => statuses.some((s) => s === "PENDING" || s === "RUNNING");

export interface ExportForm { type: ExportJobExportType; start: string; end: string; bearing: string; machines: string[]; bearings: string[] }
export type ExportBody = { export_type: ExportJobExportType; params: Record<string, unknown> };

// Backend memvalidasi params secara ketat per jenis (parameter tak dikenal = 400), jadi hanya kunci yang relevan yang dikirim.
export function buildExportBody(f: ExportForm): { error: string } | { body: ExportBody } {
  if (!f.start || !f.end) return { error: "Tanggal wajib diisi." };
  if (f.start > f.end) return { error: "Tanggal mulai harus sebelum atau sama dengan tanggal akhir." };
  const { start, end } = rangeIso(f.start, f.end);
  if (f.type === "DIAGNOSTIC_PDF") {
    if (!f.bearing) return { error: "Pilih bearing." };
    return { body: { export_type: f.type, params: { bearing_id: f.bearing, start, end } } };
  }
  if (f.type === "HISTORY_EXCEL") {
    return { body: { export_type: f.type, params: { start, end, ...(f.machines.length ? { machine_ids: f.machines } : {}), ...(f.bearings.length ? { bearing_ids: f.bearings } : {}) } } };
  }
  return { error: `Jenis ekspor tidak dikenal: ${f.type satisfies never}` };
}
