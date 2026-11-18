// Kontrak data nyata lewat proxy: field yang dipakai UI ada, nilai enum dikenal, bearing bisa diresolusi. Tidak memutasi data.
import { readFileSync } from "node:fs";
import { AlertAlertType, AlertSeverity } from "../src/generated/enums.ts";
const pw = readFileSync(`${process.env.HOME}/backup-sesiI/uji_frontend.cred`, "utf8").trim();
const j = async (p, o) => { const r = await fetch("http://localhost:5173" + p, o); return [r.status, await r.json().catch(() => ({}))]; };
const [, t] = await j("/api/v1/auth/token/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: "uji_frontend", password: pw }) });
const H = { Authorization: "Bearer " + t.access };
let fail = 0; const check = (ok, m) => { console.log((ok ? "OK    " : "GAGAL ") + m); if (!ok) fail++; };
const all = async (p) => { const out = []; let c = null; do { const [, b] = await j(c ? `${p}${p.includes("?") ? "&" : "?"}cursor=${encodeURIComponent(c)}` : p, { headers: H }); out.push(...b.results); c = b.next ? new URL(b.next).searchParams.get("cursor") : null; } while (c); return out; };
const alerts = await all("/api/v1/alerts/");
const bearings = new Set((await all("/api/v1/bearings/")).map((b) => b.id));
const need = ["id", "bearing", "spare_part", "alert_type", "severity", "triggered_at", "last_seen_at", "resolved_at"];
check(alerts.length > 0, `alert terbaca lewat proxy: ${alerts.length}`);
check(alerts.every((a) => need.every((k) => k in a)), "semua field yang dipakai UI ada");
check(alerts.every((a) => AlertAlertType.includes(a.alert_type) && AlertSeverity.includes(a.severity)), "alert_type dan severity semuanya dikenal enum hasil generator");
check(alerts.filter((a) => a.bearing).every((a) => bearings.has(a.bearing)), "setiap bearing alert bisa diresolusi dari /bearings/");
const [s401] = await j("/api/v1/alerts/");
check(s401 === 401, `tanpa token: ${s401} (kontrol, harus 401)`);
process.exit(fail ? 1 : 0);
