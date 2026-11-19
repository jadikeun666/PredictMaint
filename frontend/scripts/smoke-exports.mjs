// Kontrak data nyata ekspor lewat proxy. Hanya membaca dan mengunduh job COMPLETED yang sudah ada; tidak membuat job.
// Empat POST di bawah ditolak backend SEBELUM membuat job; skrip memeriksa jumlah job tidak berubah (job tidak bisa dihapus).
import { readFileSync } from "node:fs";
import { ExportJobExportType, ExportJobStatus } from "../src/generated/enums.ts";
const pw = readFileSync(`${process.env.HOME}/backup-sesiI/uji_frontend.cred`, "utf8").trim();
const j = async (p, o) => { const r = await fetch("http://localhost:5173" + p, o); return [r.status, await r.json().catch(() => ({}))]; };
const [, t] = await j("/api/v1/auth/token/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: "uji_frontend", password: pw }) });
const H = { Authorization: "Bearer " + t.access };
let fail = 0; const check = (ok, m) => { console.log((ok ? "OK    " : "GAGAL ") + m); if (!ok) fail++; };
const all = async (p) => { const out = []; let c = null; do { const [, b] = await j(c ? `${p}${p.includes("?") ? "&" : "?"}cursor=${encodeURIComponent(c)}` : p, { headers: H }); out.push(...b.results); c = b.next ? new URL(b.next).searchParams.get("cursor") : null; } while (c); return out; };
const jobs = await all("/api/v1/export-jobs/");
const need = ["id", "export_type", "requested_by", "params", "status", "requested_at", "completed_at", "download_url"];
check(jobs.length > 0 && jobs.every((x) => need.every((k) => k in x)), `${jobs.length} job, semua field yang dipakai UI ada`);
check(jobs.every((x) => ExportJobExportType.includes(x.export_type) && ExportJobStatus.includes(x.status)), "export_type dan status dikenal enum hasil generator");
check(jobs.every((x) => (x.status === "COMPLETED") === !!x.download_url), "download_url terisi hanya saat COMPLETED");
check(jobs.every((x) => x.params.start && x.params.end && Date.parse(x.params.end) > Date.parse(x.params.start)), "params.start dan params.end ada, akhir setelah awal");
check(!jobs.some((x) => "file_path" in x), "file_path internal tidak diekspos");
const [ds, detail] = await j(`/api/v1/export-jobs/${jobs[0].id}/`, { headers: H });
check(ds === 200 && JSON.stringify(Object.keys(detail).sort()) === JSON.stringify(Object.keys(jobs[0]).sort()), `detail job: ${ds}, kunci sama dengan item daftar`);
const MAGIC = { xlsx: [0x50, 0x4b], pdf: [0x25, 0x50, 0x44, 0x46] };
for (const x of jobs.filter((y) => y.status === "COMPLETED")) {
  const r = await fetch("http://localhost:5173" + x.download_url, { headers: H });
  const buf = new Uint8Array(await r.arrayBuffer());
  const ext = x.export_type === "DIAGNOSTIC_PDF" ? "pdf" : "xlsx";
  const cd = r.headers.get("content-disposition") ?? "";
  check(r.status === 200 && buf.length > 0, `unduh ${x.export_type}: ${r.status}, ${buf.length} byte`);
  check(MAGIC[ext].every((b, i) => buf[i] === b), `  isi berawalan magic ${ext} (${Array.from(buf.slice(0, 4)).map((b) => b.toString(16).padStart(2, "0")).join(" ")})`);
  check(new RegExp(`filename="[^"]+\\.${ext}"`).test(cd), `  Content-Disposition: ${cd}`);
}
const [nd] = await j(jobs[0].download_url);
check(nd === 401, `unduh tanpa token: ${nd} (kontrol, harus 401)`);
const post = (body) => j("/api/v1/export-jobs/", { method: "POST", headers: { ...H, "Content-Type": "application/json" }, body: JSON.stringify(body) });
const bearing = (await all("/api/v1/bearings/"))[0].id;
const ok = { start: "2026-10-28T00:00:00Z", end: "2026-10-31T00:00:00Z" };
for (const [name, body] of [
  ["jenis tak dikenal ditolak", { export_type: "CSV", params: ok }],
  ["PDF dengan parameter tak dikenal ditolak", { export_type: "DIAGNOSTIC_PDF", params: { ...ok, bearing_id: bearing, machine_ids: [] } }],
  ["PDF tanpa bearing_id ditolak", { export_type: "DIAGNOSTIC_PDF", params: ok }],
  ["Excel dengan akhir <= awal ditolak", { export_type: "HISTORY_EXCEL", params: { start: ok.end, end: ok.start } }],
]) { const [s, b] = await post(body); check(s === 400, `${name}: ${s}, galat: ${JSON.stringify(b.errors ?? b.detail).slice(0, 90)}`); }
check((await all("/api/v1/export-jobs/")).length === jobs.length, `jumlah job tidak berubah oleh uji penolakan (${jobs.length})`);
process.exit(fail ? 1 : 0);
