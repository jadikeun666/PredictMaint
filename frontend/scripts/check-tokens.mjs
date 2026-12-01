// Larang warna mentah di luar tokens.css dan src/generated (aturan: komponen hanya memakai var(--token)).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
const root = new URL("../src", import.meta.url).pathname;
const bad = [];
const walk = (d) => { for (const n of readdirSync(d)) { const p = join(d, n);
  if (statSync(p).isDirectory()) { if (n !== "generated") walk(p); continue; }
  if (!/\.(css|ts|tsx)$/.test(n) || p.endsWith("styles/tokens.css")) continue;
  readFileSync(p, "utf8").split("\n").forEach((l, i) => { if (/#[0-9a-fA-F]{3,8}\b|\b(rgb|rgba|hsl|hsla)\(/.test(l)) bad.push(`${p.replace(root, "src")}:${i + 1}: ${l.trim()}`); }); } };
walk(root);
if (bad.length) { console.log("warna mentah ditemukan:\n" + bad.join("\n")); process.exit(1); }
console.log("lint token: bersih");
