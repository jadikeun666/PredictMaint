import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthContext } from "../src/auth/auth";
import WorkOrdersPage from "../src/pages/WorkOrders";
import type { User } from "../src/api/types";
import type { UserRole } from "../src/generated/enums";
import { fakeRes, mockFetch, page, type Call } from "./helpers";

afterEach(() => vi.unstubAllGlobals());

const wo = (id: string, status: string, over: object = {}) => ({ id, bearing: "b1", alert: null, status, priority: "HIGH",
  scheduled_start: "2026-10-29T01:04:00.000Z", scheduled_end: "2026-10-29T05:04:00.000Z", actual_start: null, actual_end: null,
  assigned_technician: null, notes: "", created_at: "2026-10-29T01:00:00Z", parts: [], ...over });
const ALL = [wo("d", "DRAFT", { notes: "No compatible spare part registered" }), wo("s", "SCHEDULED"), wo("p", "IN_PROGRESS"),
  wo("c", "COMPLETED", { parts: [{ id: "x", spare_part: "sp", spare_part_sku: "SKF-1", quantity_required: 1, quantity_reserved: 1 }] })];
const routes = (rows: unknown[], transition: () => Response = () => fakeRes(200, {})) => (c: Call) => {
  if (c.url.endsWith("/transition/")) return transition();
  if (c.url.startsWith("/api/v1/work-orders/")) return fakeRes(200, page(rows));
  if (c.url.startsWith("/api/v1/machines/")) return fakeRes(200, page([{ id: "m1", name: "IMS Set 1" }]));
  if (c.url.startsWith("/api/v1/bearings/")) return fakeRes(200, page([{ id: "b1", machine: "m1", position_label: "bearing-1" }]));
  return fakeRes(200, page([]));
};
const user = (role: UserRole): User => ({ id: "u", username: "t", email: "", first_name: "", last_name: "", role, is_active: true, date_joined: "" });
function renderAs(role: UserRole) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}><MemoryRouter>
      <AuthContext.Provider value={{ user: user(role), loading: false, login: async () => {}, logout: () => {} }}><WorkOrdersPage /></AuthContext.Provider>
    </MemoryRouter></QueryClientProvider>);
}
const buttons = (id: string) => within(screen.getByTestId(`wo-${id}`)).queryAllByRole("button").map((b) => b.textContent).sort();

describe("halaman Work Order", () => {
  it("menampilkan objek, status, jadwal saran untuk DRAFT, catatan penuh, dan suku cadang", async () => {
    mockFetch(routes(ALL)); renderAs("VIEWER");
    await screen.findAllByText("IMS Set 1 / bearing-1");
    const d = screen.getByTestId("wo-d");
    expect(within(d).getByText("DRAFT")).toBeTruthy();
    expect(within(d).getByText(/saran/)).toBeTruthy();
    expect(within(d).getByText("No compatible spare part registered")).toBeTruthy();
    expect(within(screen.getByTestId("wo-c")).getByText(/SKF-1 1\/1/)).toBeTruthy();
  });

  it.each([
    ["ENGINEER", { d: ["Batalkan", "Jadwalkan"], s: ["Batalkan", "Mulai"], p: ["Batalkan", "Selesaikan"], c: [] }],
    ["ADMIN", { d: ["Batalkan", "Jadwalkan"], s: ["Batalkan", "Mulai"], p: ["Batalkan", "Selesaikan"], c: [] }],
    ["TECHNICIAN", { d: [], s: ["Mulai"], p: ["Selesaikan"], c: [] }],
    ["VIEWER", { d: [], s: [], p: [], c: [] }],
  ] as const)("%s: tombol aksi per baris", async (role, expected) => {
    mockFetch(routes(ALL)); renderAs(role);
    await screen.findByTestId("wo-d");
    for (const id of ["d", "s", "p", "c"] as const) expect(buttons(id)).toEqual(expected[id]);
  });

  it("Jadwalkan: panel terisi saran jadwal, konfirmasi mengirim ISO persis", async () => {
    const calls = mockFetch(routes(ALL)); renderAs("ENGINEER");
    fireEvent.click(within(await screen.findByTestId("wo-d")).getByRole("button", { name: "Jadwalkan" }));
    expect(await screen.findByRole("region", { name: "Konfirmasi transisi" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Konfirmasi" }));
    await waitFor(() => expect(calls.some((c) => c.method === "POST")).toBe(true));
    const post = calls.find((c) => c.method === "POST")!;
    expect(post.url).toBe("/api/v1/work-orders/d/transition/");
    expect(post.body).toEqual({ to_status: "SCHEDULED", scheduled_start: "2026-10-29T01:04:00.000Z", scheduled_end: "2026-10-29T05:04:00.000Z" });
    await waitFor(() => expect(screen.queryByRole("region", { name: "Konfirmasi transisi" })).toBeNull());
  });

  it("akhir jadwal tidak setelah awal: ditolak di klien, tanpa POST", async () => {
    const calls = mockFetch(routes(ALL)); renderAs("ENGINEER");
    fireEvent.click(within(await screen.findByTestId("wo-d")).getByRole("button", { name: "Jadwalkan" }));
    const start = (await screen.findByLabelText("Awal jadwal")) as HTMLInputElement;
    fireEvent.change(screen.getByLabelText("Akhir jadwal"), { target: { value: start.value } });
    fireEvent.click(screen.getByRole("button", { name: "Konfirmasi" }));
    expect(await screen.findByText("Akhir jadwal harus setelah awal.")).toBeTruthy();
    expect(calls.some((c) => c.method === "POST")).toBe(false);
  });

  it("membatalkan pekerjaan berjalan butuh catatan", async () => {
    const calls = mockFetch(routes(ALL)); renderAs("ENGINEER");
    fireEvent.click(within(await screen.findByTestId("wo-p")).getByRole("button", { name: "Batalkan" }));
    fireEvent.click(await screen.findByRole("button", { name: "Konfirmasi" }));
    expect(await screen.findByText("Catatan pembatalan wajib diisi.")).toBeTruthy();
    expect(calls.some((c) => c.method === "POST")).toBe(false);
    fireEvent.change(screen.getByLabelText("Catatan pembatalan"), { target: { value: "sensor salah" } });
    fireEvent.click(screen.getByRole("button", { name: "Konfirmasi" }));
    await waitFor(() => expect(calls.some((c) => c.method === "POST")).toBe(true));
    expect(calls.find((c) => c.method === "POST")!.body).toEqual({ to_status: "CANCELLED", notes: "sensor salah" });
  });

  it("galat server ditampilkan apa adanya dan panel tetap terbuka", async () => {
    mockFetch(routes(ALL, () => fakeRes(409, { detail: "Transisi tidak valid dari COMPLETED" }))); renderAs("TECHNICIAN");
    fireEvent.click(within(await screen.findByTestId("wo-s")).getByRole("button", { name: "Mulai" }));
    fireEvent.click(await screen.findByRole("button", { name: "Konfirmasi" }));
    expect(await screen.findByText(/Transisi tidak valid dari COMPLETED/)).toBeTruthy();
    expect(screen.getByRole("region", { name: "Konfirmasi transisi" })).toBeTruthy();
  });

  it("keadaan kosong", async () => {
    mockFetch(routes([])); renderAs("VIEWER");
    expect(await screen.findByText("Belum ada Work Order.")).toBeTruthy();
  });
});
