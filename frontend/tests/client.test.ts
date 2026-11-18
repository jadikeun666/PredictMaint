import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearTokens, cursorOf, fetchAll, getAccess, request, setAuthLostHandler, setTokens } from "../src/api/client";
import { fakeRes, mockFetch, page } from "./helpers";

beforeEach(() => { clearTokens(); setAuthLostHandler(() => {}); });
afterEach(() => vi.unstubAllGlobals());

describe("request", () => {
  it("menyertakan Bearer", async () => {
    setTokens("tok");
    const calls = mockFetch(() => fakeRes(200, { ok: 1 }));
    await request("/api/v1/x/");
    expect(calls[0].auth).toBe("Bearer tok");
  });

  it("401 -> refresh -> ulang sekali dengan token baru", async () => {
    setTokens("old", "r1");
    const calls = mockFetch((c) =>
      c.url.endsWith("/auth/token/refresh/") ? fakeRes(200, { access: "new" })
      : c.auth === "Bearer new" ? fakeRes(200, { v: 1 })
      : fakeRes(401, { code: "token_not_valid", detail: "x" }));
    await expect(request("/api/v1/x/")).resolves.toEqual({ v: 1 });
    expect(calls.map((c) => c.url)).toEqual(["/api/v1/x/", "/api/v1/auth/token/refresh/", "/api/v1/x/"]);
    expect(calls[1].body).toEqual({ refresh: "r1" });
    expect(getAccess()).toBe("new");
  });

  it("dua 401 bersamaan hanya memicu satu refresh", async () => {
    setTokens("old", "r1");
    const calls = mockFetch((c) =>
      c.url.endsWith("/auth/token/refresh/") ? fakeRes(200, { access: "new" })
      : c.auth === "Bearer new" ? fakeRes(200, {})
      : fakeRes(401, { code: "token_not_valid", detail: "x" }));
    await Promise.all([request("/api/v1/a/"), request("/api/v1/b/")]);
    expect(calls.filter((c) => c.url.endsWith("/refresh/"))).toHaveLength(1);
  });

  it("refresh gagal -> token dibersihkan, handler dipanggil, galat diteruskan", async () => {
    setTokens("old", "r1");
    const lost = vi.fn();
    setAuthLostHandler(lost);
    mockFetch(() => fakeRes(401, { code: "token_not_valid", detail: "kedaluwarsa" }));
    await expect(request("/api/v1/x/")).rejects.toMatchObject({ status: 401, code: "token_not_valid" });
    expect(lost).toHaveBeenCalledOnce();
    expect(getAccess()).toBeNull();
    expect(sessionStorage.getItem("pm.refresh")).toBeNull();
  });

  it("login salah (401 di /auth/) tidak memicu refresh", async () => {
    setTokens("old", "r1");
    const calls = mockFetch(() => fakeRes(401, { code: "no_active_account", detail: "salah" }));
    await expect(request("/api/v1/auth/token/", { method: "POST", body: {} })).rejects.toMatchObject({ code: "no_active_account" });
    expect(calls).toHaveLength(1);
  });

  it("memetakan galat validasi dan galat tanpa code", async () => {
    mockFetch((c) => c.url.includes("/v/") ? fakeRes(400, { code: "validation_error", detail: "d", errors: { f: ["wajib"] } }) : fakeRes(409, {}));
    await expect(request("/api/v1/v/")).rejects.toMatchObject({ status: 400, code: "validation_error", errors: { f: ["wajib"] } });
    await expect(request("/api/v1/m/")).rejects.toMatchObject({ status: 409, code: "http_409" });
  });
});

describe("cursor", () => {
  it("cursorOf mengambil parameter dari URL absolut", () => {
    expect(cursorOf("http://localhost:8000/api/v1/m/?cursor=abc%3D")).toBe("abc=");
    expect(cursorOf(null)).toBeNull();
  });

  it("fetchAll mengikuti halaman lewat path relatif", async () => {
    const calls = mockFetch((c) => c.url === "/api/v1/m/"
      ? fakeRes(200, page([1], "http://localhost:8000/api/v1/m/?cursor=abc"))
      : fakeRes(200, page([2])));
    await expect(fetchAll<number>("/api/v1/m/")).resolves.toEqual([1, 2]);
    expect(calls.map((c) => c.url)).toEqual(["/api/v1/m/", "/api/v1/m/?cursor=abc"]);
  });
});
