const fmt = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" });
export const fmtLocal = (iso: string) => fmt.format(new Date(iso));
export const fmtUtc = (iso: string) => new Date(iso).toISOString().replace("T", " ").slice(0, 19) + " UTC";

// shortcut: ambang basi 1 jam; sesuaikan dengan interval ingest sebenarnya (IMS nyata: 10 menit).
export const STALE_AFTER_MS = 3_600_000;
export const isStale = (iso: string, now = Date.now()) => now - Date.parse(iso) > STALE_AFTER_MS;

// Umur relatif untuk penanda data lama; nilai absolut tetap ditampilkan berdampingan (komponen Time).
export function relativeAge(iso: string, now = Date.now()): string {
  const min = Math.floor((now - Date.parse(iso)) / 60_000);
  if (min < 1) return "baru saja";
  if (min < 60) return `${min} menit lalu`;
  const h = Math.floor(min / 60);
  return h < 24 ? `${h} jam lalu` : `${Math.floor(h / 24)} hari lalu`;
}
export const newestIso = (xs: readonly (string | null | undefined)[]): string | null =>
  xs.reduce<string | null>((n, x) => (x && (!n || Date.parse(x) > Date.parse(n)) ? x : n), null);
