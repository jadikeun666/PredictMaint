import { describe, expect, it } from "vitest";
import { canManageParts, canMoveStock } from "../src/auth/permissions";
import { buildPartBody, isLow, validateMovement, type PartForm } from "../src/lib/inventory";

describe("isLow (inventory.md section 4: stok < titik pesan ulang, ketat)", () => {
  it("di bawah = rendah; sama atau di atas = tidak", () => {
    expect(isLow(1, 2)).toBe(true);
    expect(isLow(2, 2)).toBe(false);
    expect(isLow(3, 2)).toBe(false);
    expect(isLow(0, 0)).toBe(false);
  });
});

describe("validateMovement (cermin validasi backend)", () => {
  it("RECEIPT valid, dengan dan tanpa catatan", () => {
    expect(validateMovement("RECEIPT", "5", "")).toEqual({ body: { movement_type: "RECEIPT", quantity: 5 } });
    expect(validateMovement("RECEIPT", "5", " dari PT A ")).toEqual({ body: { movement_type: "RECEIPT", quantity: 5, reason: "dari PT A" } });
  });
  it.each([
    ["0", "Jumlah penerimaan harus bilangan bulat positif."],
    ["-3", "Jumlah penerimaan harus bilangan bulat positif."],
    ["2.5", "Jumlah harus bilangan bulat."],
    ["abc", "Jumlah harus bilangan bulat."],
    ["", "Jumlah wajib diisi."],
    ["3000000000", "Jumlah terlalu besar."],
  ])("RECEIPT %j ditolak", (q, msg) => expect(validateMovement("RECEIPT", q, "")).toEqual({ error: msg }));
  it("ADJUSTMENT: nol ditolak, alasan wajib, nilai bertanda diterima", () => {
    expect(validateMovement("ADJUSTMENT", "0", "stok opname")).toEqual({ error: "Jumlah penyesuaian tidak boleh nol." });
    expect(validateMovement("ADJUSTMENT", "-3", "")).toEqual({ error: "Alasan penyesuaian wajib diisi." });
    expect(validateMovement("ADJUSTMENT", "-3", "   ")).toEqual({ error: "Alasan penyesuaian wajib diisi." });
    expect(validateMovement("ADJUSTMENT", "-3", "opname")).toEqual({ body: { movement_type: "ADJUSTMENT", quantity: -3, reason: "opname" } });
    expect(validateMovement("ADJUSTMENT", "+4", "x")).toEqual({ body: { movement_type: "ADJUSTMENT", quantity: 4, reason: "x" } });
  });
});

const form = (o: Partial<PartForm> = {}): PartForm =>
  ({ sku: "X-1", name: "Seal", quantity_on_hand: "3", reorder_point: "1", reorder_quantity: "2", unit_cost: "", supplier: "", ...o });
describe("buildPartBody", () => {
  it("create menyertakan stok awal; kolom kosong menjadi null", () => {
    expect(buildPartBody(form(), "create")).toEqual({ body: { sku: "X-1", name: "Seal", quantity_on_hand: 3, reorder_point: 1, reorder_quantity: 2, unit_cost: null, supplier: null } });
  });
  it("edit TIDAK mengirim quantity_on_hand (hanya berubah lewat pergerakan stok), dan mengabaikan nilai basi di formnya", () => {
    const r = buildPartBody(form({ quantity_on_hand: "x" }), "edit");
    expect(r).toEqual({ body: { sku: "X-1", name: "Seal", reorder_point: 1, reorder_quantity: 2, unit_cost: null, supplier: null } });
    expect("body" in r && "quantity_on_hand" in r.body).toBe(false);
  });
  it("harga tetap berupa string persis seperti diketik; pemasok dipangkas", () => {
    expect(buildPartBody(form({ unit_cost: "12.50", supplier: " PT A " }), "create")).toMatchObject({ body: { unit_cost: "12.50", supplier: "PT A" } });
    expect(buildPartBody(form({ unit_cost: "12.5" }), "create")).toMatchObject({ body: { unit_cost: "12.5" } });
  });
  it.each([
    [{ sku: "  " }, "SKU wajib diisi."],
    [{ name: "" }, "Nama wajib diisi."],
    [{ quantity_on_hand: "x" }, "Stok awal harus bilangan bulat tidak negatif."],
    [{ reorder_point: "-1" }, "Titik pesan ulang harus bilangan bulat tidak negatif."],
    [{ reorder_point: "1.5" }, "Titik pesan ulang harus bilangan bulat tidak negatif."],
    [{ reorder_quantity: "" }, "Jumlah pesan ulang harus bilangan bulat tidak negatif."],
    [{ unit_cost: "12.555" }, "Harga satuan harus angka non-negatif dengan maksimal 2 desimal."],
    [{ unit_cost: "-1" }, "Harga satuan harus angka non-negatif dengan maksimal 2 desimal."],
    [{ unit_cost: "abc" }, "Harga satuan harus angka non-negatif dengan maksimal 2 desimal."],
  ] as [Partial<PartForm>, string][])("ditolak %j", (o, msg) => expect(buildPartBody(form(o), "create")).toEqual({ error: msg }));
});

describe("izin inventory per role (api.md)", () => {
  it.each([["ADMIN", true], ["ENGINEER", true], ["TECHNICIAN", false], ["VIEWER", false]] as const)("%s catat stok: %s", (r, ok) => expect(canMoveStock(r)).toBe(ok));
  it.each([["ADMIN", true], ["ENGINEER", false], ["TECHNICIAN", false], ["VIEWER", false]] as const)("%s kelola part: %s", (r, ok) => expect(canManageParts(r)).toBe(ok));
});
