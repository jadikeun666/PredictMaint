import { describe, it, expect } from "vitest";
import css from "../src/styles/tokens.css?raw";
import { contrastRatio } from "../src/lib/contrast";

const P: Record<string, string> = Object.fromEntries(
  [...css.matchAll(/--(p-[a-z0-9-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]),
);
const rows: [string, string, string, number][] = [];
for (const t of ["d", "l"]) {
  const g = (n: string) => P[`p-${t}-${n}`];
  const add = (label: string, a: string, b: string, min: number) => rows.push([`${t}: ${label}`, g(a), g(b), min]);
  add("text/bg", "text", "bg", 4.5); add("text/surface", "text", "surface", 4.5);
  add("muted/surface", "muted", "surface", 4.5); add("muted/raised", "muted", "raised", 4.5);
  add("on-accent/accent", "on-accent", "accent", 4.5); add("accent/surface", "accent", "surface", 3); add("on-accent/critical (tombol hapus)", "on-accent", "critical", 4.5);
  add("border-strong/surface (kontrol interaktif)", "border-strong", "surface", 3);
  add("border-strong/raised (kontrol interaktif)", "border-strong", "raised", 3);
  for (const s of ["info", "warning", "high", "critical", "ok", "offline"]) add(`${s}/surface`, s, "surface", 4.5);
  for (const s of ["info", "warning", "high", "critical"]) add(`${s}/raised`, s, "raised", 4.5);
}
describe("kontras token (WCAG AA)", () => {
  it("semua pasangan terdefinisi", () => { for (const [, a, b] of rows) { expect(a).toBeTruthy(); expect(b).toBeTruthy(); } });
  it.each(rows)("%s", (_n, a, b, min) => { expect(contrastRatio(a, b)).toBeGreaterThanOrEqual(min); });
});
