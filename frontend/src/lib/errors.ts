import { ApiError } from "../api/client";

export function errText(e: unknown): string {
  if (!(e instanceof ApiError)) return "galat jaringan";
  const f = Object.entries(e.errors ?? {}).map(([k, v]) => `${k}: ${v.join(", ")}`).join("; ");
  return f ? `${e.detail} (${f})` : e.detail;
}
