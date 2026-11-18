// Kontrak data nyata untuk dashboard lewat proxy: urutan "terbaru dulu", enum dikenal, field RUL lengkap. Tidak memutasi data.
import { readFileSync } from "node:fs";
import { PredictionFaultClass } from "../src/generated/enums.ts";
const pw = readFileSync(`${process.env.HOME}/backup-sesiI/uji_frontend.cred`, "utf8").trim();
const j = async (p, o) => { const r = await fetch("http://localhost:5173" + p, o); return [r.status, await r.json().catch(() => ({}))]; };
const [, t] = await j("/api/v1/auth/token/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: "uji_frontend", password: pw }) });
const H = { Authorization: "Bearer " + t.access };
let fail = 0; const check = (ok, m) => { console.log((ok ? "OK    " : "GAGAL ") + m); if (!ok) fail++; };
const [, bp] = await j("/api/v1/bearings/", { headers: H });
for (const b of bp.results) {
  for (const type of ["CLASSIFICATION", "RUL"]) {
    const [s, pg] = await j(`/api/v1/predictions/?bearing=${b.id}&prediction_type=${type}`, { headers: H });
    const r = pg.results ?? [];
    check(s === 200 && Array.isArray(pg.results), `${b.position_label} ${type}: ${s}, ${r.length} baris; terbaru: ${r[0]?.predicted_at ?? "-"}`);
    check(r.every((x, i) => i === 0 || r[i - 1].predicted_at >= x.predicted_at), `  urutan menurun (baris pertama = terbaru)`);
    if (type === "CLASSIFICATION") check(r.every((x) => PredictionFaultClass.includes(x.fault_class) && x.classification_confidence !== null), "  fault_class dikenal enum, keyakinan terisi");
    else check(r.every((x) => x.predicted_rul_hours !== null && x.rul_confidence_band_low_hours !== null && x.rul_confidence_band_high_hours !== null), "  RUL dan pita terisi");
  }
}
const [, ac] = await j("/api/v1/alerts/?resolved=false", { headers: H });
check(ac.results.every((a) => a.resolved_at === null), `filter resolved=false: ${ac.results.length} alert, semuanya belum selesai`);
process.exit(fail ? 1 : 0);
