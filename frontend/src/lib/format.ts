const fmt = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" });
export const fmtLocal = (iso: string) => fmt.format(new Date(iso));
export const fmtUtc = (iso: string) => new Date(iso).toISOString().replace("T", " ").slice(0, 19) + " UTC";

// shortcut: ambang basi 1 jam; sesuaikan dengan interval ingest sebenarnya (IMS nyata: 10 menit).
export const STALE_AFTER_MS = 3_600_000;
export const isStale = (iso: string, now = Date.now()) => now - Date.parse(iso) > STALE_AFTER_MS;
