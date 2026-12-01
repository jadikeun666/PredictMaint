import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthContext } from "../src/auth/auth";
import { saveBlob } from "../src/lib/download";
import { rangeIso } from "../src/lib/gantt";
import ExportsPage from "../src/pages/Exports";
import type { User } from "../src/api/types";
import type { UserRole } from "../src/generated/enums";
import { fakeRes, mockFetch, page, type Call } from "./helpers";

vi.mock("../src/lib/download", () => ({ saveBlob: vi.fn() }));
afterEach(() => { vi.unstubAllGlobals(); vi.mocked(saveBlob).mockClear(); });

const job = (id: string, over: object = {}) => ({ id, export_type: "HISTORY_EXCEL", requested_by: "u", params: { start: "2026-10-28T00:00:00Z", end: "2026-10-31T00:00:00Z" },
  status: "COMPLETED", requested_at: "2026-10-29T01:10:53Z", completed_at: "2026-10-29T01:10:54Z", download_url: `/api/v1/export-jobs/${id}/download/`, ...over });
const running = { status: "PENDING", download_url: null, completed_at: null };

interface Setup { jobs?: unknown[] | (() => unknown[]); write?: (c: Call) => Response }
const routes = (o: Setup = {}) => (c: Call) => {
  if (c.method === "POST") return (o.write ?? (() => fakeRes(202, job("new", running))))(c);
  if (c.url.endsWith("/download/")) return fakeRes(200, {}, { headers: { "Content-Disposition": 'attachment; filename="history_excel-j1.xlsx"' }, blob: new Blob(["PK"]) });
  if (c.url.startsWith("/api/v1/export-jobs/")) return fakeRes(200, page(typeof o.jobs === "function" ? o.jobs() : (o.jobs ?? [])));
  if (c.url.startsWith("/api/v1/machines/")) return fakeRes(200, page([{ id: "m1", name: "IMS Set 1" }]));
  if (c.url.startsWith("/api/v1/bearings/")) return fakeRes(200, page([{ id: "b1", machine: "m1", position_label: "bearing-1" }]));
  return fakeRes(200, page([]));
};
const user = (role: UserRole): User => ({ id: "u", username: "t", email: "", first_name: "", last_name: "", role, is_active: true, date_joined: "" });
function renderAs(role: UserRole, o: Setup = {}) {
  const calls = mockFetch(routes(o));
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}><MemoryRouter>
      <AuthContext.Provider value={{ user: user(role), loading: false, login: async () => {}, logout: () => {} }}><ExportsPage /></AuthContext.Provider>
    </MemoryRouter></QueryClientProvider>);
  return calls;
}
const posts = (calls: Call[]) => calls.filter((c) => c.method === "POST");
async function fillPdf() {
  await screen.findByRole("option", { name: "IMS Set 1 / bearing-1" });
  fireEvent.change(screen.getByLabelText("Bearing"), { target: { value: "b1" } });
  fireEvent.change(screen.getByLabelText("Dari"), { target: { value: "2026-11-01" } });
  fireEvent.change(screen.getByLabelText("Sampai"), { target: { value: "2026-11-05" } });
}

describe("daftar job", () => {
  it("menampilkan jenis, status, pemohon, dan aksi sesuai status", async () => {
    renderAs("VIEWER", { jobs: [job("j1"), job("j2", { ...running, export_type: "DIAGNOSTIC_PDF", requested_by: "orang-lain-123" }), job("j3", { status: "FAILED", download_url: null })] });
    const j1 = within(await screen.findByTestId("job-j1")), j2 = within(screen.getByTestId("job-j2")), j3 = within(screen.getByTestId("job-j3"));
    expect(j1.getByText("COMPLETED")).toBeTruthy();
    expect(j1.getByText("Anda")).toBeTruthy();
    expect(j1.getByRole("button", { name: "Unduh" })).toBeTruthy();
    expect(j2.getByText("Memproses…")).toBeTruthy();
    expect(j2.queryByRole("button", { name: "Unduh" })).toBeNull();
    expect(j2.getByText("orang-la")).toBeTruthy();
    expect(j3.getByText(/Gagal; ajukan permintaan baru/)).toBeTruthy();
  });
  it("keadaan kosong", async () => {
    renderAs("VIEWER");
    expect(await screen.findByText("Belum ada ekspor.")).toBeTruthy();
  });
  it("polling: job PENDING berubah menjadi COMPLETED tanpa muat ulang halaman", async () => {
    let n = 0;
    renderAs("VIEWER", { jobs: () => [job("j1", n++ === 0 ? running : {})] });
    expect(await screen.findByText("Memproses…")).toBeTruthy();
    expect(await screen.findByRole("button", { name: "Unduh" }, { timeout: 4500 })).toBeTruthy();
  }, 8000);
});

describe("unduh", () => {
  it("mengunduh lewat fetch dan menyimpan dengan nama dari server", async () => {
    const calls = renderAs("TECHNICIAN", { jobs: [job("j1")] });
    fireEvent.click(await screen.findByRole("button", { name: "Unduh" }));
    await waitFor(() => expect(saveBlob).toHaveBeenCalledOnce());
    expect(vi.mocked(saveBlob).mock.calls[0][1]).toBe("history_excel-j1.xlsx");
    expect(calls.some((c) => c.url === "/api/v1/export-jobs/j1/download/" && c.method === "GET")).toBe(true);
  });
  it("galat unduh ditampilkan dan tidak menyimpan apa pun", async () => {
    mockFetch((c) => c.url.endsWith("/download/") ? fakeRes(404, { code: "not_found", detail: "File export tidak ditemukan di penyimpanan." }) : routes({ jobs: [job("j1")] })(c));
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={qc}><MemoryRouter><AuthContext.Provider value={{ user: user("VIEWER"), loading: false, login: async () => {}, logout: () => {} }}><ExportsPage /></AuthContext.Provider></MemoryRouter></QueryClientProvider>);
    fireEvent.click(await screen.findByRole("button", { name: "Unduh" }));
    expect(await screen.findByText(/File export tidak ditemukan/)).toBeTruthy();
    expect(saveBlob).not.toHaveBeenCalled();
  });
});

describe("form permintaan", () => {
  it.each([["ENGINEER", true], ["ADMIN", true], ["TECHNICIAN", false], ["VIEWER", false]] as const)("%s melihat form: %s", async (role, shown) => {
    renderAs(role);
    await screen.findByText("Belum ada ekspor.");
    expect(!!screen.queryByRole("region", { name: "Minta ekspor" })).toBe(shown);
    expect(!!screen.queryByText("Hanya ENGINEER dan ADMIN dapat meminta ekspor.")).toBe(!shown);
  });
  it("PDF: mengirim POST dengan params persis dan menampilkan pemberitahuan", async () => {
    const calls = renderAs("ENGINEER");
    await fillPdf();
    fireEvent.click(screen.getByRole("button", { name: "Buat ekspor" }));
    await waitFor(() => expect(posts(calls)).toHaveLength(1));
    const r = rangeIso("2026-11-01", "2026-11-05");
    expect(posts(calls)[0]).toMatchObject({ url: "/api/v1/export-jobs/", body: { export_type: "DIAGNOSTIC_PDF", params: { bearing_id: "b1", start: r.start, end: r.end } } });
    expect(await screen.findByText(/Permintaan diterima/)).toBeTruthy();
  });
  it("PDF tanpa bearing ditolak di klien tanpa POST", async () => {
    const calls = renderAs("ENGINEER");
    await screen.findByRole("option", { name: "IMS Set 1 / bearing-1" });
    fireEvent.click(screen.getByRole("button", { name: "Buat ekspor" }));
    expect(await screen.findByText("Pilih bearing.")).toBeTruthy();
    expect(posts(calls)).toHaveLength(0);
  });
  it("Excel: pilihan bearing hilang, filter muncul, params hanya memuat yang dipilih", async () => {
    const calls = renderAs("ADMIN");
    await screen.findByLabelText("IMS Set 1", { selector: "select option, input" }).catch(() => null);
    fireEvent.change(await screen.findByLabelText("Jenis"), { target: { value: "HISTORY_EXCEL" } });
    expect(screen.queryByLabelText("Bearing")).toBeNull();
    fireEvent.change(screen.getByLabelText("Dari"), { target: { value: "2026-11-01" } });
    fireEvent.change(screen.getByLabelText("Sampai"), { target: { value: "2026-11-05" } });
    fireEvent.click(await screen.findByLabelText("IMS Set 1"));
    fireEvent.click(screen.getByRole("button", { name: "Buat ekspor" }));
    await waitFor(() => expect(posts(calls)).toHaveLength(1));
    const r = rangeIso("2026-11-01", "2026-11-05");
    expect(posts(calls)[0].body).toEqual({ export_type: "HISTORY_EXCEL", params: { start: r.start, end: r.end, machine_ids: ["m1"] } });
  });
  it("galat validasi bertingkat dari server ditampilkan apa adanya", async () => {
    renderAs("ENGINEER", { write: () => fakeRes(400, { code: "validation_error", detail: "Data tidak valid", errors: { params: { foo: ["Parameter tidak dikenal"] } } }) });
    await fillPdf();
    fireEvent.click(screen.getByRole("button", { name: "Buat ekspor" }));
    expect(await screen.findByText(/Data tidak valid.*params.*Parameter tidak dikenal/)).toBeTruthy();
  });
  it("layanan antrean mati (503) ditampilkan", async () => {
    renderAs("ENGINEER", { write: () => fakeRes(503, { code: "service_unavailable", detail: "Layanan antrean tidak tersedia." }) });
    await fillPdf();
    fireEvent.click(screen.getByRole("button", { name: "Buat ekspor" }));
    expect(await screen.findByText(/Layanan antrean tidak tersedia/)).toBeTruthy();
  });
});
