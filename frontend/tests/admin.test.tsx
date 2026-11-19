import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthContext } from "../src/auth/auth";
import AdminPage from "../src/pages/Admin";
import type { User } from "../src/api/types";
import type { UserRole } from "../src/generated/enums";
import { fakeRes, mockFetch, page, type Call } from "./helpers";

afterEach(() => vi.unstubAllGlobals());

const USERS = [
  { id: "u1", username: "admin_curl", email: "a@x.id", first_name: "", last_name: "", role: "ADMIN", is_active: true, date_joined: "2026-09-26T05:29:24Z" },
  { id: "u2", username: "teknisi1", email: "", first_name: "Budi", last_name: "S", role: "TECHNICIAN", is_active: true, date_joined: "2026-10-01T00:00:00Z" }];
const MACHINES = [{ id: "m1", name: "IMS Set 1", location: "Lab", machine_type: "rig", criticality: "MEDIUM", created_at: "2026-10-29T01:01:16Z" }];
const BEARINGS = [
  { id: "b1", machine: "m1", position_label: "bearing-1", bearing_model: "Rexnord ZA-2115", ball_diameter_mm: "8.410", pitch_diameter_mm: "71.500", contact_angle_deg: "15.17", num_balls: 16, installed_at: null, status: "ACTIVE" },
  { id: "b2", machine: "m1", position_label: "bearing-2", bearing_model: "X", ball_diameter_mm: null, pitch_diameter_mm: null, contact_angle_deg: null, num_balls: null, installed_at: null, status: "ACTIVE" }];
const SENSORS = [{ id: "s1", bearing: "b1", sensor_type: "ACCELEROMETER", axis: "RADIAL", sample_rate_hz: 20000, source: "SIMULATED", mqtt_topic: "factory/ims-set-1/bearing-1/vibration" }];

interface Setup { users?: unknown[]; write?: (c: Call) => Response }
const routes = (o: Setup = {}) => (c: Call) => {
  if (c.method !== "GET") return (o.write ?? (() => (c.method === "DELETE" ? fakeRes(204) : fakeRes(200, {}))))(c);
  if (c.url.startsWith("/api/v1/users/")) return fakeRes(200, page(o.users ?? USERS));
  if (c.url.startsWith("/api/v1/machines/")) return fakeRes(200, page(MACHINES));
  if (c.url.startsWith("/api/v1/bearings/")) return fakeRes(200, page(BEARINGS));
  if (c.url.startsWith("/api/v1/sensors/")) return fakeRes(200, page(SENSORS));
  return fakeRes(200, page([]));
};
const me = (role: UserRole): User => ({ id: "u1", username: "admin_curl", email: "", first_name: "", last_name: "", role, is_active: true, date_joined: "" });
function renderAdmin(role: UserRole, tab: string, o: Setup = {}) {
  const calls = mockFetch(routes(o));
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}><MemoryRouter initialEntries={[`/admin?tab=${tab}`]}>
      <AuthContext.Provider value={{ user: me(role), loading: false, login: async () => {}, logout: () => {} }}><AdminPage /></AuthContext.Provider>
    </MemoryRouter></QueryClientProvider>);
  return calls;
}
const writes = (calls: Call[]) => calls.filter((c) => c.method !== "GET");
const row = async (id: string) => within(await screen.findByTestId(`row-${id}`));
const change = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("akses", () => {
  it.each(["ENGINEER", "TECHNICIAN", "VIEWER"] as const)("%s: ditolak tanpa satu pun permintaan ke endpoint admin", async (role) => {
    const calls = renderAdmin(role, "users");
    expect(screen.getByText("Hanya ADMIN dapat mengakses halaman ini.")).toBeTruthy();
    await new Promise((r) => setTimeout(r, 60));
    expect(calls).toHaveLength(0);
  });
  it("tab berupa tautan yang bisa di-deep-link dan menandai yang aktif", async () => {
    renderAdmin("ADMIN", "users");
    expect((await screen.findByRole("link", { name: "Mesin" })).getAttribute("href")).toBe("/admin?tab=machines");
    expect(screen.getByRole("link", { name: "Pengguna" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Mesin" }).getAttribute("aria-current")).toBeNull();
  });
});

describe("pengguna", () => {
  it("akun sendiri ditandai Anda dan tidak bisa dihapus dari UI; akun lain bisa diubah dan dihapus", async () => {
    renderAdmin("ADMIN", "users");
    const r1 = await row("u1"), r2 = await row("u2");
    expect(r1.getByText("Anda")).toBeTruthy();
    expect(r1.queryByRole("button", { name: /^Hapus/ })).toBeNull();
    expect(r1.getByRole("button", { name: /^Ubah/ })).toBeTruthy();
    expect(r2.queryByText("Anda")).toBeNull();
    expect(r2.getByRole("button", { name: /^Hapus/ })).toBeTruthy();
  });
  it("membuat: body hanya berisi yang terisi, dengan is_active dan password apa adanya", async () => {
    const calls = renderAdmin("ADMIN", "users");
    fireEvent.click(await screen.findByRole("button", { name: "Tambah pengguna" }));
    change("Username", "budi"); change("Peran", "VIEWER"); change("Password", "rahasia-123");
    fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
    await waitFor(() => expect(writes(calls)).toHaveLength(1));
    expect(writes(calls)[0]).toMatchObject({ method: "POST", url: "/api/v1/users/", body: { username: "budi", role: "VIEWER", is_active: true, password: "rahasia-123" } });
    expect(Object.keys(writes(calls)[0].body as object).sort()).toEqual(["is_active", "password", "role", "username"]);
    await waitFor(() => expect(screen.queryByRole("region", { name: "Tambah pengguna" })).toBeNull());
  });
  it("galat server muncul di dekat field-nya; galat umum tetap ditampilkan", async () => {
    renderAdmin("ADMIN", "users", { write: () => fakeRes(400, { code: "validation_error", detail: "Data tidak valid", errors: { password: ["Password terlalu pendek"] } }) });
    fireEvent.click(await screen.findByRole("button", { name: "Tambah pengguna" }));
    change("Username", "budi"); change("Peran", "VIEWER"); change("Password", "1");
    fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
    const msg = await screen.findByText("Password terlalu pendek");
    expect(msg.parentElement?.textContent).toContain("Password");
    expect(screen.getByLabelText("Password").getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByText(/Data tidak valid/)).toBeTruthy();
  });
  it("keadaan kosong", async () => {
    renderAdmin("ADMIN", "users", { users: [] });
    expect(await screen.findByText("Belum ada data.")).toBeTruthy();
  });
});

describe("mesin: ubah dan hapus", () => {
  it("ubah: terisi dari data; PATCH hanya field yang berubah", async () => {
    const calls = renderAdmin("ADMIN", "machines");
    fireEvent.click((await row("m1")).getByRole("button", { name: /^Ubah/ }));
    expect((screen.getByLabelText("Lokasi") as HTMLInputElement).value).toBe("Lab");
    change("Lokasi", "Lab 2");
    fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
    await waitFor(() => expect(writes(calls)).toHaveLength(1));
    expect(writes(calls)[0]).toMatchObject({ method: "PATCH", url: "/api/v1/machines/m1/", body: { location: "Lab 2" } });
    expect(writes(calls)[0].body).toEqual({ location: "Lab 2" });
  });
  it("ubah tanpa perubahan: ditolak di klien tanpa permintaan", async () => {
    const calls = renderAdmin("ADMIN", "machines");
    fireEvent.click((await row("m1")).getByRole("button", { name: /^Ubah/ }));
    fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
    expect(await screen.findByText("Tidak ada perubahan.")).toBeTruthy();
    expect(writes(calls)).toHaveLength(0);
  });
  it("hapus: butuh konfirmasi bernama; Batal tidak mengirim apa pun", async () => {
    const calls = renderAdmin("ADMIN", "machines");
    fireEvent.click((await row("m1")).getByRole("button", { name: /^Hapus/ }));
    const region = within(await screen.findByRole("region", { name: "Konfirmasi hapus" }));
    expect(region.getByText("IMS Set 1")).toBeTruthy();
    fireEvent.click(region.getByRole("button", { name: "Batal" }));
    expect(screen.queryByRole("region", { name: "Konfirmasi hapus" })).toBeNull();
    expect(writes(calls)).toHaveLength(0);
  });
  it("hapus: DELETE terkirim dan panel menutup", async () => {
    const calls = renderAdmin("ADMIN", "machines");
    fireEvent.click((await row("m1")).getByRole("button", { name: /^Hapus/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Ya, hapus" }));
    await waitFor(() => expect(writes(calls)).toHaveLength(1));
    expect(writes(calls)[0]).toMatchObject({ method: "DELETE", url: "/api/v1/machines/m1/" });
    await waitFor(() => expect(screen.queryByRole("region", { name: "Konfirmasi hapus" })).toBeNull());
  });
  it("hapus ditolak 409 (masih dirujuk): detail server ditampilkan dan panel tetap terbuka", async () => {
    renderAdmin("ADMIN", "machines", { write: () => fakeRes(409, { detail: "Tidak bisa menghapus: masih dirujuk registry.Bearing (3)." }) });
    fireEvent.click((await row("m1")).getByRole("button", { name: /^Hapus/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Ya, hapus" }));
    expect(await screen.findByText(/masih dirujuk registry\.Bearing \(3\)/)).toBeTruthy();
    expect(screen.getByRole("region", { name: "Konfirmasi hapus" })).toBeTruthy();
  });
});

describe("bearing dan sensor", () => {
  it("bearing: pilihan mesin dari data; body bertipe benar", async () => {
    const calls = renderAdmin("ADMIN", "bearings");
    fireEvent.click(await screen.findByRole("button", { name: "Tambah bearing" }));
    await screen.findByRole("option", { name: "IMS Set 1" });
    change("Mesin", "m1"); change("Label posisi", "drive-end"); change("Model bearing", "SKF 6205");
    change("Diameter bola d (mm)", "7.94"); change("Diameter pitch D (mm)", "39.04"); change("Sudut kontak φ (derajat)", "0"); change("Jumlah bola n", "9");
    fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
    await waitFor(() => expect(writes(calls)).toHaveLength(1));
    expect(writes(calls)[0].body).toEqual({ machine: "m1", position_label: "drive-end", bearing_model: "SKF 6205", ball_diameter_mm: "7.94", pitch_diameter_mm: "39.04", contact_angle_deg: "0", num_balls: 9, status: "ACTIVE" });
  });
  it("bearing tanpa geometri ditandai belum lengkap; yang lengkap menampilkan nilainya", async () => {
    renderAdmin("ADMIN", "bearings");
    expect((await row("b2")).getByText(/geometri belum lengkap/)).toBeTruthy();
    expect((await row("b1")).getByText(/d 8\.410 · D 71\.500/)).toBeTruthy();
  });
  it("sensor: topic MQTT tampil apa adanya; form ubah tidak punya Bearing, form tambah punya", async () => {
    renderAdmin("ADMIN", "sensors");
    expect((await row("s1")).getByText("factory/ims-set-1/bearing-1/vibration")).toBeTruthy();
    fireEvent.click((await row("s1")).getByRole("button", { name: /^Ubah/ }));
    expect(screen.queryByLabelText("Bearing")).toBeNull();
    expect((screen.getByLabelText("Laju sampel (Hz)") as HTMLInputElement).value).toBe("20000");
    fireEvent.click(screen.getByRole("button", { name: "Batal" }));
    fireEvent.click(screen.getByRole("button", { name: "Tambah sensor" }));
    expect(await screen.findByLabelText("Bearing")).toBeTruthy();
  });
});
