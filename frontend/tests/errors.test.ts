import { describe, expect, it } from "vitest";
import { ApiError } from "../src/api/client";
import { errText } from "../src/lib/errors";

describe("errText", () => {
  it("galat per-field berupa daftar", () => {
    expect(errText(new ApiError(400, "validation_error", "Data tidak valid", { quantity: ["terlalu besar", "negatif"] }))).toBe("Data tidak valid (quantity: terlalu besar, negatif)");
  });
  it("galat bertingkat (dict di dalam errors.params) tidak melempar dan tetap terbaca", () => {
    const e = new ApiError(400, "validation_error", "Data tidak valid", { params: { foo: ["Parameter tidak dikenal"] } } as unknown as Record<string, string[]>);
    const t = errText(e);
    expect(t).toContain("params");
    expect(t).toContain("Parameter tidak dikenal");
  });
  it("tanpa errors dan galat jaringan", () => {
    expect(errText(new ApiError(409, "http_409", "Konflik"))).toBe("Konflik");
    expect(errText(new TypeError("x"))).toBe("galat jaringan");
  });
});
