import { vi } from "vitest";

export interface Call { url: string; method: string; auth: string | null; body: unknown }
export const fakeRes = (status: number, body: unknown = {}, extra: { headers?: Record<string, string>; blob?: Blob } = {}): Response =>
  ({ ok: status >= 200 && status < 300, status, statusText: "", json: async () => body,
    headers: { get: (k: string) => extra.headers?.[k] ?? null }, blob: async () => extra.blob ?? new Blob([]) }) as unknown as Response;
export const page = <T,>(results: T[], next: string | null = null) => ({ next, previous: null, results });

export function mockFetch(handler: (c: Call) => Response | Promise<Response>) {
  const calls: Call[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit = {}) => {
    const h = (init.headers ?? {}) as Record<string, string>;
    const c: Call = { url, method: init.method ?? "GET", auth: h.Authorization ?? null, body: init.body ? JSON.parse(String(init.body)) : undefined };
    calls.push(c);
    return handler(c);
  }));
  return calls;
}
