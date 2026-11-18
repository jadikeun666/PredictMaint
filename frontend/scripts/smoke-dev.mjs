// Verifikasi nyata lewat proxy Vite (:5173) ke Django (:8000) dan daphne (:8001). Tidak mencetak password/token.
import { readFileSync } from "node:fs";
const cred = (process.env.UJI_CRED ?? `${process.env.HOME}/backup-sesiI/uji_frontend.cred`);
const pw = readFileSync(cred, "utf8").trim();
const post = async (body) => { const r = await fetch("http://localhost:5173/api/v1/auth/token/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); return [r.status, await r.json().catch(() => ({}))]; };
let fail = 0; const check = (ok, msg) => { console.log((ok ? "OK    " : "GAGAL ") + msg); if (!ok) fail++; };
const [s1, b1] = await post({ username: "uji_frontend", password: "salah" });
check(s1 === 401 && b1.code === "no_active_account", `login salah via proxy: ${s1} code=${b1.code} (harus 401 no_active_account)`);
const [s2, b2] = await post({ username: "uji_frontend", password: pw });
check(s2 === 200 && !!b2.access, `login benar via proxy: ${s2}`);
const ws = (token, ping) => new Promise((resolve) => {
  const out = { msgs: [], close: null }; const w = new WebSocket("ws://localhost:5173/ws/live/");
  const t = setTimeout(() => { out.timeout = true; w.close(); }, 8000);
  w.onopen = () => w.send(JSON.stringify({ type: "auth", token }));
  w.onmessage = (e) => { const m = JSON.parse(e.data); out.msgs.push(m.type ?? m.channel);
    if (m.type === "auth_ok" && ping) w.send(JSON.stringify({ type: "ping" })); else if (m.type === "auth_ok" || m.type === "pong") setTimeout(() => w.close(1000), 200); };
  w.onclose = (e) => { clearTimeout(t); out.close = e.code; resolve(out); }; w.onerror = () => {};
});
const ok = await ws(b2.access, true);
check(ok.msgs.includes("auth_ok") && ok.msgs.includes("pong"), `WS auth+ping via proxy: pesan=${JSON.stringify(ok.msgs)} close=${ok.close}`);
const bad = await ws("bukan-jwt", false);
check(bad.close === 4401 && !bad.msgs.includes("auth_ok"), `WS token palsu: close=${bad.close} (harus 4401, kontrol)`);
process.exit(fail ? 1 : 0);
