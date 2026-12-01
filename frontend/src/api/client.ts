import type { Page } from "./types";

export class ApiError extends Error {
  constructor(public status: number, public code: string, public detail: string, public errors?: Record<string, string[]>) { super(detail); }
}

const REFRESH_KEY = "pm.refresh";
let access: string | null = null;
let onAuthLost: () => void = () => {};
let refreshing: Promise<string> | null = null;

const store = () => { try { return sessionStorage; } catch { return null; } };
export const getAccess = () => access;
export const getRefresh = () => store()?.getItem(REFRESH_KEY) ?? null;
export function setTokens(a: string, refresh?: string) { access = a; if (refresh) store()?.setItem(REFRESH_KEY, refresh); }
export function clearTokens() { access = null; store()?.removeItem(REFRESH_KEY); }
export function setAuthLostHandler(f: () => void) { onAuthLost = f; }

async function toError(res: Response): Promise<ApiError> {
  let b: { code?: string; detail?: string; errors?: Record<string, string[]> } = {};
  try { b = await res.json(); } catch { /* badan bukan JSON */ }
  return new ApiError(res.status, b.code ?? `http_${res.status}`, b.detail ?? res.statusText, b.errors);
}

export function refreshAccess(): Promise<string> {
  refreshing ??= (async () => {
    const refresh = getRefresh();
    if (!refresh) throw new ApiError(401, "no_refresh_token", "Sesi berakhir");
    const res = await fetch("/api/v1/auth/token/refresh/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ refresh }) });
    if (!res.ok) throw await toError(res);
    const b = (await res.json()) as { access: string; refresh?: string };
    setTokens(b.access, b.refresh);
    return b.access;
  })().finally(() => { refreshing = null; });
  return refreshing;
}

async function authedFetch(path: string, init: { method?: string; body?: unknown } = {}): Promise<Response> {
  const send = (token: string | null) => fetch(path, {
    method: init.method ?? "GET",
    headers: { ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  let res = await send(access);
  if (res.status === 401 && !path.startsWith("/api/v1/auth/")) {
    try { res = await send(await refreshAccess()); } catch (e) { clearTokens(); onAuthLost(); throw e; }
  }
  return res;
}

export async function request<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await authedFetch(path, init);
  if (!res.ok) throw await toError(res);
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

// Unduhan berkas: butuh header Bearer, jadi tidak bisa berupa tautan biasa.
export async function requestBlob(path: string): Promise<{ blob: Blob; filename: string | null }> {
  const res = await authedFetch(path);
  if (!res.ok) throw await toError(res);
  const m = /filename="?([^";]+)"?/.exec(res.headers.get("Content-Disposition") ?? "");
  return { blob: await res.blob(), filename: m ? m[1] : null };
}

// Backend mengirim `next` sebagai URL absolut; hanya cursor-nya yang dipakai, path tetap relatif (lewat proxy).
export const cursorOf = (next: string | null): string | null => (next ? new URL(next, "http://x").searchParams.get("cursor") : null);

// shortcut: memuat semua halaman; ganti dengan pencarian per id bila data melewati beberapa ratus baris.
export async function fetchAll<T>(path: string): Promise<T[]> {
  const out: T[] = [];
  let cursor: string | null = null;
  do {
    const url: string = cursor ? `${path}${path.includes("?") ? "&" : "?"}cursor=${encodeURIComponent(cursor)}` : path;
    const p: Page<T> = await request<Page<T>>(url);
    out.push(...p.results);
    cursor = cursorOf(p.next);
  } while (cursor);
  return out;
}
