import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearTokens, getAccess, requestBlob, setAuthLostHandler, setTokens } from "../src/api/client";
import { fakeRes, mockFetch } from "./helpers";

beforeEach(() => { clearTokens(); setAuthLostHandler(() => {}); });
afterEach(() => vi.unstubAllGlobals());
const CD = { "Content-Disposition": 'attachment; filename="history_excel-1.xlsx"' };

describe("requestBlob", () => {
  it("mengambil nama berkas dari Content-Disposition, menyertakan Bearer, dan mengembalikan isi", async () => {
    setTokens("tok");
    const calls = mockFetch(() => fakeRes(200, {}, { headers: CD, blob: new Blob(["PK"]) }));
    const r = await requestBlob("/api/v1/export-jobs/1/download/");
    expect(r.filename).toBe("history_excel-1.xlsx");
    expect(r.blob.size).toBe(2);
    expect(calls[0].auth).toBe("Bearer tok");
  });
  it("tanpa header nama berkas -> null", async () => {
    mockFetch(() => fakeRes(200, {}, { blob: new Blob(["x"]) }));
    expect((await requestBlob("/api/v1/x/")).filename).toBeNull();
  });
  it("401 -> refresh -> ulang sekali dengan token baru", async () => {
    setTokens("old", "r1");
    const calls = mockFetch((c) => c.url.endsWith("/refresh/") ? fakeRes(200, { access: "new" })
      : c.auth === "Bearer new" ? fakeRes(200, {}, { headers: CD, blob: new Blob(["PK"]) }) : fakeRes(401, { code: "token_not_valid", detail: "x" }));
    await expect(requestBlob("/api/v1/export-jobs/1/download/")).resolves.toMatchObject({ filename: "history_excel-1.xlsx" });
    expect(calls).toHaveLength(3);
    expect(getAccess()).toBe("new");
  });
  it("galat server menjadi ApiError dengan code", async () => {
    mockFetch(() => fakeRes(409, { code: "conflict", detail: "Export belum siap diunduh (status=RUNNING)." }));
    await expect(requestBlob("/api/v1/export-jobs/1/download/")).rejects.toMatchObject({ status: 409, code: "conflict" });
  });
});
