// Kontrak data nyata inventory lewat proxy dan keselarasan aturan validasi klien dengan backend.
// Tiga POST di bawah ditolak backend SEBELUM menulis; skrip memeriksa jumlah movement tidak berubah.
import { readFileSync } from "node:fs";
import { StockMovementMovementType } from "../src/generated/enums.ts";
const pw = readFileSync(`${process.env.HOME}/backup-sesiI/uji_frontend.cred`, "utf8").trim();
const j = async (p, o) => { const r = await fetch("http://localhost:5173" + p, o); return [r.status, await r.json().catch(() => ({}))]; };
const [, t] = await j("/api/v1/auth/token/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: "uji_frontend", password: pw }) });
const H = { Authorization: "Bearer " + t.access };
let fail = 0; const check = (ok, m) => { console.log((ok ? "OK    " : "GAGAL ") + m); if (!ok) fail++; };
const all = async (p) => { const out = []; let c = null; do { const [, b] = await j(c ? `${p}${p.includes("?") ? "&" : "?"}cursor=${encodeURIComponent(c)}` : p, { headers: H }); out.push(...b.results); c = b.next ? new URL(b.next).searchParams.get("cursor") : null; } while (c); return out; };
const parts = await all("/api/v1/spare-parts/");
check(parts.length > 0 && parts.every((p) => ["id", "sku", "name", "quantity_on_hand", "reorder_point", "reorder_quantity", "unit_cost", "supplier"].every((k) => k in p) && Number.isInteger(p.quantity_on_hand) && Number.isInteger(p.reorder_point)), `${parts.length} suku cadang, field dan tipe sesuai`);
const mv = await all("/api/v1/stock-movements/");
check(mv.every((m) => ["id", "spare_part", "spare_part_sku", "movement_type", "quantity", "reference_work_order", "timestamp", "reason"].every((k) => k in m)), `${mv.length} movement, field lengkap`);
check(mv.every((m) => StockMovementMovementType.includes(m.movement_type)), "movement_type dikenal enum hasil generator");
check(mv.every((m, i) => i === 0 || mv[i - 1].timestamp >= m.timestamp), "riwayat terurut menurun (terbaru dulu)");
check(mv.filter((m) => m.movement_type === "ISSUE").every((m) => m.reference_work_order && m.quantity < 0), "setiap ISSUE bernilai negatif dan punya referensi Work Order");
check(mv.filter((m) => m.movement_type === "RECEIPT").every((m) => m.quantity > 0), "setiap RECEIPT bernilai positif");
const first = parts[0].id;
const [, withF] = await j(`/api/v1/stock-movements/?spare_part=${first}`, { headers: H });
console.log(`INFO  filter ?spare_part=: server ${withF.results.length} baris vs hitungan lokal ${mv.filter((m) => m.spare_part === first).length} dari total ${mv.length} (halaman tidak memakai filter server)`);
const low = await all("/api/v1/alerts/?alert_type=LOW_STOCK&resolved=false");
check(low.every((a) => a.alert_type === "LOW_STOCK" && a.resolved_at === null && a.spare_part), `${low.length} alert LOW_STOCK aktif, semuanya bertipe LOW_STOCK, belum selesai, punya spare_part`);
console.log(`INFO  suku cadang di bawah titik pesan ulang: ${parts.filter((p) => p.quantity_on_hand < p.reorder_point).length}; alert LOW_STOCK aktif: ${low.length}`);
const post = (body) => j("/api/v1/stock-movements/", { method: "POST", headers: { ...H, "Content-Type": "application/json" }, body: JSON.stringify(body) });
const before = mv.length;
for (const [name, body] of [["ISSUE manual ditolak", { spare_part: first, movement_type: "ISSUE", quantity: -1 }],
  ["RECEIPT berjumlah 0 ditolak", { spare_part: first, movement_type: "RECEIPT", quantity: 0 }],
  ["ADJUSTMENT tanpa alasan ditolak", { spare_part: first, movement_type: "ADJUSTMENT", quantity: -1 }]]) {
  const [s, b] = await post(body);
  check(s === 400, `${name}: ${s}, field galat: ${Object.keys(b.errors ?? {}).join(",") || "-"}`);
}
check((await all("/api/v1/stock-movements/")).length === before, `jumlah movement tidak berubah oleh uji penolakan (${before})`);
const [s401] = await j("/api/v1/spare-parts/");
check(s401 === 401, `tanpa token: ${s401} (kontrol, harus 401)`);
process.exit(fail ? 1 : 0);
