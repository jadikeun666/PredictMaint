const fmt = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" });
export const fmtLocal = (iso: string) => fmt.format(new Date(iso));
export const fmtUtc = (iso: string) => new Date(iso).toISOString().replace("T", " ").slice(0, 19) + " UTC";
