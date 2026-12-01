// Kontrak data nyata admin lewat proxy. Hanya membaca; semua POST/DELETE di bawah dirancang ditolak server SEBELUM menulis.
// Jumlah baris keempat sumber daya diperiksa tidak berubah. DELETE mesin dan ubah peran admin sengaja TIDAK diuji (berisiko merusak data jika penjaga gagal).
import { readFileSync } from "node:fs";
import { BearingStatus, MachineCriticality, SensorAxis, SensorSensorType, SensorSource, UserRole } from "../src/generated/enums.ts";
const pw = readFileSync(`${process.env.HOME}/backup-sesiI/uji_frontend.cred`, "utf8").trim();
const j = async (p, o) => { const r = await fetch("http://localhost:5173" + p, o); return [r.status, await r.json().catch(() => ({}))]; };
const [, t] = await j("/api/v1/auth/token/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: "uji_frontend", password: pw }) });
const H = { Authorization: "Bearer " + t.access };
let fail = 0; const check = (ok, m) => { console.log((ok ? "OK    " : "GAGAL ") + m); if (!ok) fail++; };
const all = async (p) => { const out = []; let c = null; do { const [, b] = await j(c ? `${p}${p.includes("?") ? "&" : "?"}cursor=${encodeURIComponent(c)}` : p, { headers: H }); out.push(...b.results); c = b.next ? new URL(b.next).searchParams.get("cursor") : null; } while (c); return out; };
const [users, machines, bearings, sensors] = await Promise.all(["users", "machines", "bearings", "sensors"].map((x) => all(`/api/v1/${x}/`)));
const has = (rows, keys) => rows.length > 0 && rows.every((r) => keys.every((k) => k in r));
check(has(users, ["id", "username", "email", "first_name", "last_name", "role", "is_active", "date_joined"]) && users.every((u) => UserRole.includes(u.role)), `${users.length} pengguna, field lengkap, role dikenal enum`);
check(users.every((u) => !("password" in u) && !("is_staff" in u) && !("is_superuser" in u)), "hash password dan hak staf tidak diekspos");
check(has(machines, ["id", "name", "location", "machine_type", "criticality", "created_at"]) && machines.every((m) => MachineCriticality.includes(m.criticality)), `${machines.length} mesin, field lengkap`);
check(has(bearings, ["id", "machine", "position_label", "bearing_model", "ball_diameter_mm", "pitch_diameter_mm", "contact_angle_deg", "num_balls", "installed_at", "status"]) && bearings.every((b) => BearingStatus.includes(b.status)), `${bearings.length} bearing, field lengkap`);
check(bearings.every((b) => [b.ball_diameter_mm, b.pitch_diameter_mm, b.contact_angle_deg].every((x) => x === null || /^\d+\.\d+$/.test(x)) && (b.num_balls === null || Number.isInteger(b.num_balls))), "geometri: desimal berupa string, num_balls bilangan bulat atau null");
check(has(sensors, ["id", "bearing", "sensor_type", "axis", "sample_rate_hz", "source", "mqtt_topic"]) && sensors.every((s) => SensorSensorType.includes(s.sensor_type) && SensorAxis.includes(s.axis) && SensorSource.includes(s.source) && Number.isInteger(s.sample_rate_hz)), `${sensors.length} sensor, field lengkap, enum dikenal`);
check(new Set(sensors.map((s) => s.bearing)).size === sensors.length, "satu sensor per bearing");
const post = (p, body) => j(p, { method: "POST", headers: { ...H, "Content-Type": "application/json" }, body: JSON.stringify(body) });
const [, me] = await j("/api/v1/users/me/", { headers: H });
const m0 = machines[0].id;
for (const [name, p, body] of [
  ["pengguna duplikat dengan password lemah ditolak", "/api/v1/users/", { username: users[0].username, role: "VIEWER", password: "123" }],
  ["mesin tanpa nama ditolak", "/api/v1/machines/", { name: "", criticality: "MEDIUM" }],
  ["bearing dengan d >= D ditolak", "/api/v1/bearings/", { machine: m0, position_label: "zz-smoke", bearing_model: "X", ball_diameter_mm: "10.000", pitch_diameter_mm: "5.000", contact_angle_deg: "0", num_balls: 8, status: "ACTIVE" }],
  ["bearing dengan label berisi / ditolak", "/api/v1/bearings/", { machine: m0, position_label: "a/b", bearing_model: "X", status: "ACTIVE" }],
  ["sensor kedua untuk bearing yang sudah punya sensor ditolak", "/api/v1/sensors/", { bearing: sensors[0].bearing, sensor_type: "ACCELEROMETER", axis: "RADIAL", sample_rate_hz: 48000, source: "SIMULATED" }],
]) { const [s, b] = await post(p, body); check(s === 400, `${name}: ${s}, field galat: ${Object.keys(b.errors ?? {}).join(",") || b.detail}`); }
const [ds, db] = await j(`/api/v1/users/${me.id}/`, { method: "DELETE", headers: H });
check(ds === 409, `hapus akun sendiri ditolak: ${ds} ${db.detail ?? ""}`);
const after = await Promise.all(["users", "machines", "bearings", "sensors"].map((x) => all(`/api/v1/${x}/`)));
check(after.map((a) => a.length).join() === [users, machines, bearings, sensors].map((a) => a.length).join(), `jumlah baris tidak berubah (${[users, machines, bearings, sensors].map((a) => a.length).join("/")})`);
const [s401] = await j("/api/v1/users/");
check(s401 === 401, `tanpa token: ${s401} (kontrol, harus 401)`);
process.exit(fail ? 1 : 0);
