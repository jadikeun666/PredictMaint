import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthContext } from "../src/auth/auth";
import InventoryPage from "../src/pages/Inventory";
import type { User } from "../src/api/types";
import type { UserRole } from "../src/generated/enums";
import { fakeRes, mockFetch, page, type Call } from "./helpers";

afterEach(() => vi.unstubAllGlobals());

const part = (id: string, sku: string, over: object = {}) => ({ id, sku, name: `Nama ${sku}`, quantity_on_hand: 5, reorder_point: 2, reorder_quantity: 5, unit_cost: null, supplier: null, ...over });
const PARTS = [part("p1", "SKF-1", { quantity_on_hand: 1 }), part("p2", "SKF-2", { quantity_on_hand: 2, supplier: "PT Maju", reorder_quantity: 10 }),
  part("p3", "SKF-3", { quantity_on_hand: 0, reorder_point: 3, reorder_quantity: 4, supplier: "PT Maju" })];
const alert = (id: string, sp: string) => ({ id, bearing: null, spare_part: sp, alert_type: "LOW_STOCK", severity: "WARNING", related_prediction: null,
  triggered_at: "2026-11-12T06:00:00Z", last_seen_at: "2026-11-17T15:00:00Z", resolved_at: null, resolved_by: null });
const mov = (id: string, over: object = {}) => ({ id, spare_part: "p1", spare_part_sku: "SKF-1", movement_type: "RECEIPT", quantity: 5, reference_work_order: null, timestamp: "2026-11-10T01:00:00Z", reason: null, ...over });

interface Setup { parts?: unknown[]; alerts?: unknown[]; movements?: unknown[]; write?: (c: Call) => Response }
const routes = (o: Setup = {}) => (c: Call) => {
  if (c.method !== "GET") return (o.write ?? (() => fakeRes(201, {})))(c);
  if (c.url.startsWith("/api/v1/spare-parts/")) return fakeRes(200, page(o.parts ?? PARTS));
  if (c.url.startsWith("/api/v1/alerts/")) return fakeRes(200, page(o.alerts ?? []));
  if (c.url.startsWith("/api/v1/stock-movements/")) return fakeRes(200, page(o.movements ?? []));
  return fakeRes(404, {});
};
const user = (role: UserRole): User => ({ id: "u", username: "t", email: "", first_name: "", last_name: "", role, is_active: true, date_joined: "" });
function renderAs(role: UserRole, o: Setup = {}) {
  const calls = mockFetch(routes(o));
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}><MemoryRouter>
      <AuthContext.Provider value={{ user: user(role), loading: false, login: async () => {}, logout: () => {} }}><InventoryPage /></AuthContext.Provider>
    </MemoryRouter></QueryClientProvider>);
  return calls;
}
const writes = (calls: Call[]) => calls.filter((c) => c.method !== "GET");
const rowOf = async (id: string) => within(await screen.findByTestId(`part-${id}`));

describe("tabel suku cadang", () => {
  it("penanda rendah hanya bila stok < titik (batas sama = tidak rendah); saran pemesanan hanya teks", async () => {
    renderAs("VIEWER");
    const r1 = await rowOf("p1"), r2 = await rowOf("p2"), r3 = await rowOf("p3");
    expect(r1.getByText(/Di bawah titik pesan ulang/)).toBeTruthy();
    expect(r2.queryByText(/Di bawah titik pesan ulang/)).toBeNull();
    expect(r1.getByText(/Saran: pesan 5 unit dari pemasok belum diisi/)).toBeTruthy();
    expect(r3.getByText(/Saran: pesan 4 unit dari PT Maju/)).toBeTruthy();
    expect(r2.queryByText(/Saran: pesan/)).toBeNull();
  });

  it("alert LOW_STOCK aktif ditampilkan; bila stok sudah cukup, dijelaskan hanya RECEIPT yang menyelesaikannya", async () => {
    renderAs("VIEWER", { alerts: [alert("al1", "p2")] });
    const r2 = await rowOf("p2");
    expect(await r2.findByText(/Alert LOW_STOCK aktif/)).toBeTruthy();
    expect(r2.getByText(/hanya selesai otomatis lewat penerimaan \(RECEIPT\)/)).toBeTruthy();
    expect((await rowOf("p1")).queryByText(/Alert LOW_STOCK aktif/)).toBeNull();
  });

  it.each([
    ["ADMIN", { move: true, edit: true, add: true }], ["ENGINEER", { move: true, edit: false, add: false }],
    ["TECHNICIAN", { move: false, edit: false, add: false }], ["VIEWER", { move: false, edit: false, add: false }],
  ] as const)("%s: tombol aksi", async (role, x) => {
    renderAs(role);
    const r = await rowOf("p1");
    expect(!!r.queryByRole("button", { name: "Catat stok" })).toBe(x.move);
    expect(!!r.queryByRole("button", { name: "Ubah" })).toBe(x.edit);
    expect(!!screen.queryByRole("button", { name: "Tambah suku cadang" })).toBe(x.add);
  });

  it("keadaan kosong", async () => {
    renderAs("VIEWER", { parts: [], movements: [] });
    expect(await screen.findByText("Belum ada suku cadang terdaftar.")).toBeTruthy();
    expect(await screen.findByText("Belum ada pergerakan stok.")).toBeTruthy();
  });
});

describe("pergerakan stok", () => {
  it("riwayat: tanda, alasan, dan tautan Work Order untuk ISSUE", async () => {
    renderAs("VIEWER", { movements: [mov("m1", { movement_type: "ISSUE", quantity: -1, reference_work_order: "w1" }), mov("m2", { reason: "dari PT A" })] });
    const m1 = within(await screen.findByTestId("mv-m1")), m2 = within(await screen.findByTestId("mv-m2"));
    expect(m1.getByText("-1")).toBeTruthy();
    expect(m1.getByRole("link", { name: "Work Order terkait" }).getAttribute("href")).toBe("/work-orders?wo=w1");
    expect(m2.getByText("+5")).toBeTruthy();
    expect(m2.getByText("dari PT A")).toBeTruthy();
  });

  async function openMove() {
    const calls = renderAs("ENGINEER");
    fireEvent.click((await rowOf("p1")).getByRole("button", { name: "Catat stok" }));
    const panel = within(await screen.findByRole("region", { name: "Catat pergerakan stok" }));
    return { calls, panel };
  }

  it("panel terisi dari baris yang diklik; ISSUE tidak ditawarkan", async () => {
    const { panel } = await openMove();
    expect((panel.getByLabelText("Suku cadang") as HTMLSelectElement).value).toBe("p1");
    const kinds = within(panel.getByLabelText("Jenis")).getAllByRole("option").map((o) => o.textContent);
    expect(kinds).toEqual(["RECEIPT", "ADJUSTMENT"]);
  });

  it("RECEIPT berjumlah 0 ditolak di klien tanpa POST", async () => {
    const { calls, panel } = await openMove();
    fireEvent.change(panel.getByLabelText("Jumlah"), { target: { value: "0" } });
    fireEvent.click(panel.getByRole("button", { name: "Simpan" }));
    expect(await panel.findByText("Jumlah penerimaan harus bilangan bulat positif.")).toBeTruthy();
    expect(writes(calls)).toHaveLength(0);
  });

  it("RECEIPT valid mengirim POST dengan kuantitas bilangan bulat dan menutup panel", async () => {
    const { calls, panel } = await openMove();
    fireEvent.change(panel.getByLabelText("Jumlah"), { target: { value: "5" } });
    fireEvent.click(panel.getByRole("button", { name: "Simpan" }));
    await waitFor(() => expect(writes(calls)).toHaveLength(1));
    expect(writes(calls)[0]).toMatchObject({ method: "POST", url: "/api/v1/stock-movements/", body: { spare_part: "p1", movement_type: "RECEIPT", quantity: 5 } });
    await waitFor(() => expect(screen.queryByRole("region", { name: "Catat pergerakan stok" })).toBeNull());
  });

  it("ADJUSTMENT butuh alasan; dengan alasan mengirim kuantitas bertanda", async () => {
    const { calls, panel } = await openMove();
    fireEvent.change(panel.getByLabelText("Jenis"), { target: { value: "ADJUSTMENT" } });
    fireEvent.change(panel.getByLabelText("Jumlah"), { target: { value: "-1" } });
    fireEvent.click(panel.getByRole("button", { name: "Simpan" }));
    expect(await panel.findByText("Alasan penyesuaian wajib diisi.")).toBeTruthy();
    expect(writes(calls)).toHaveLength(0);
    fireEvent.change(panel.getByLabelText("Alasan penyesuaian"), { target: { value: "stok opname" } });
    fireEvent.click(panel.getByRole("button", { name: "Simpan" }));
    await waitFor(() => expect(writes(calls)).toHaveLength(1));
    expect(writes(calls)[0].body).toEqual({ spare_part: "p1", movement_type: "ADJUSTMENT", quantity: -1, reason: "stok opname" });
  });

  it("galat server ditampilkan apa adanya dan panel tetap terbuka", async () => {
    const calls = renderAs("ENGINEER", { write: () => fakeRes(400, { code: "validation_error", detail: "Data tidak valid", errors: { quantity: ["terlalu besar"] } }) });
    fireEvent.click((await rowOf("p1")).getByRole("button", { name: "Catat stok" }));
    const panel = within(await screen.findByRole("region", { name: "Catat pergerakan stok" }));
    fireEvent.change(panel.getByLabelText("Jumlah"), { target: { value: "5" } });
    fireEvent.click(panel.getByRole("button", { name: "Simpan" }));
    expect(await panel.findByText(/Data tidak valid.*quantity: terlalu besar/)).toBeTruthy();
    expect(writes(calls)).toHaveLength(1);
  });
});

describe("form suku cadang (ADMIN)", () => {
  it("tambah: ada Stok awal; body bertipe benar", async () => {
    const calls = renderAs("ADMIN");
    fireEvent.click(await screen.findByRole("button", { name: "Tambah suku cadang" }));
    const panel = within(await screen.findByRole("region", { name: "Form suku cadang" }));
    fireEvent.change(panel.getByLabelText("SKU"), { target: { value: "X-1" } });
    fireEvent.change(panel.getByLabelText("Nama"), { target: { value: "Seal" } });
    fireEvent.change(panel.getByLabelText("Stok awal"), { target: { value: "3" } });
    fireEvent.change(panel.getByLabelText("Titik pesan ulang"), { target: { value: "1" } });
    fireEvent.change(panel.getByLabelText("Jumlah pesan ulang"), { target: { value: "2" } });
    fireEvent.click(panel.getByRole("button", { name: "Simpan" }));
    await waitFor(() => expect(writes(calls)).toHaveLength(1));
    expect(writes(calls)[0]).toMatchObject({ method: "POST", url: "/api/v1/spare-parts/",
      body: { sku: "X-1", name: "Seal", quantity_on_hand: 3, reorder_point: 1, reorder_quantity: 2, unit_cost: null, supplier: null } });
  });

  it("ubah: tanpa Stok awal; PATCH tanpa quantity_on_hand, terisi dari data", async () => {
    const calls = renderAs("ADMIN");
    fireEvent.click((await rowOf("p1")).getByRole("button", { name: "Ubah" }));
    const panel = within(await screen.findByRole("region", { name: "Form suku cadang" }));
    expect(panel.queryByLabelText("Stok awal")).toBeNull();
    expect((panel.getByLabelText("SKU") as HTMLInputElement).value).toBe("SKF-1");
    fireEvent.change(panel.getByLabelText("Nama"), { target: { value: "Bearing X" } });
    fireEvent.click(panel.getByRole("button", { name: "Simpan" }));
    await waitFor(() => expect(writes(calls)).toHaveLength(1));
    expect(writes(calls)[0]).toMatchObject({ method: "PATCH", url: "/api/v1/spare-parts/p1/" });
    expect(writes(calls)[0].body).toEqual({ sku: "SKF-1", name: "Bearing X", reorder_point: 2, reorder_quantity: 5, unit_cost: null, supplier: null });
  });
});
