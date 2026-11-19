import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import GanttPage from "../src/pages/Gantt";
import { fakeRes, mockFetch, page, type Call } from "./helpers";

afterEach(() => vi.unstubAllGlobals());

const bar = (id: string, start: string, end: string, over: object = {}) => ({ id, bearing_id: "b1", bearing_position_label: "bearing-1", status: "SCHEDULED",
  priority: "HIGH", priority_rank: 2, scheduled_start: start, scheduled_end: end, assigned_technician: null, label: `bar-${id}`, in_conflict: false, conflicts_with: [], ...over });
const gantt = { range: { start: "2026-11-19T00:00:00Z", end: "2026-12-03T00:00:00Z" }, machines: [
  { id: "m1", name: "IMS Set 1", criticality: "MEDIUM", work_orders: [
    bar("a", "2026-11-20T00:00:00Z", "2026-11-20T04:00:00Z", { in_conflict: true, conflicts_with: ["b"] }),
    bar("b", "2026-11-20T02:00:00Z", "2026-11-20T06:00:00Z", { in_conflict: true, conflicts_with: ["a"], priority: "URGENT" }),
    bar("c", "2026-11-25T00:00:00Z", "2026-11-25T04:00:00Z") ] },
  { id: "m2", name: "CWRU Test Rig 1", criticality: "HIGH", work_orders: [] } ] };
const routes = (c: Call) => {
  if (c.url.startsWith("/api/v1/gantt/")) return fakeRes(200, gantt);
  if (c.url.startsWith("/api/v1/machines/")) return fakeRes(200, page(gantt.machines.map((m) => ({ id: m.id, name: m.name }))));
  return fakeRes(200, page([]));
};
const ganttUrls = (calls: Call[]) => calls.filter((c) => c.url.startsWith("/api/v1/gantt/")).map((c) => new URL(c.url, "http://x").searchParams);
function renderPage() {
  const calls = mockFetch(routes);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}><MemoryRouter><GanttPage /></MemoryRouter></QueryClientProvider>);
  return calls;
}

describe("halaman Gantt", () => {
  it("satu baris per mesin, termasuk mesin tanpa pekerjaan", async () => {
    renderPage();
    expect(await screen.findByText("IMS Set 1", { selector: "strong" })).toBeTruthy();
    expect(screen.getByText("CWRU Test Rig 1", { selector: "strong" })).toBeTruthy();
    expect(screen.getByText("Tidak ada pekerjaan terjadwal dalam rentang ini.")).toBeTruthy();
  });

  it("bar bentrok ditandai (atribut, teks aksesibel) dan ditumpuk ke lajur berbeda", async () => {
    renderPage();
    const a = await screen.findByRole("link", { name: /bar-a.*bentrok dengan 1/ });
    const b = screen.getByRole("link", { name: /bar-b.*bentrok dengan 1/ });
    const c = screen.getByRole("link", { name: /bar-c/ });
    expect(a.getAttribute("data-conflict")).toBe("true");
    expect(c.getAttribute("data-conflict")).toBe("false");
    expect(a.getAttribute("data-lane")).not.toBe(b.getAttribute("data-lane"));
  });

  it("legenda prioritas memuat keempat tingkat berurutan (warna tidak berdiri sendiri)", async () => {
    renderPage();
    await screen.findByText("IMS Set 1", { selector: "strong" });
    const items = within(screen.getByRole("list", { name: "Legenda prioritas" })).getAllByRole("listitem").map((li) => li.textContent);
    expect(items).toEqual(["LOW", "MEDIUM", "HIGH", "URGENT"]);
  });

  it("bar tertaut ke Work Order terkait", async () => {
    renderPage();
    expect((await screen.findByRole("link", { name: /bar-c/ })).getAttribute("href")).toBe("/work-orders?wo=c");
  });

  it("meminta rentang eksplisit tanpa filter secara bawaan", async () => {
    const calls = renderPage();
    await screen.findByText("IMS Set 1", { selector: "strong" });
    const p = ganttUrls(calls)[0];
    expect(p.get("start")).toBeTruthy(); expect(p.get("end")).toBeTruthy();
    expect(p.has("priority") || p.has("status") || p.has("machine")).toBe(false);
  });

  it("filter prioritas, status, dan mesin masuk ke query", async () => {
    const calls = renderPage();
    fireEvent.click(await screen.findByLabelText("URGENT"));
    await waitFor(() => expect(ganttUrls(calls).some((p) => p.get("priority") === "URGENT")).toBe(true));
    fireEvent.click(screen.getByLabelText("IN_PROGRESS"));
    await waitFor(() => expect(ganttUrls(calls).some((p) => p.get("status") === "IN_PROGRESS")).toBe(true));
    fireEvent.click(await screen.findByLabelText("CWRU Test Rig 1"));
    await waitFor(() => expect(ganttUrls(calls).some((p) => p.get("machine") === "m2")).toBe(true));
  });

  it("rentang terbalik ditolak di klien tanpa permintaan baru", async () => {
    const calls = renderPage();
    await screen.findByText("IMS Set 1", { selector: "strong" });
    const before = ganttUrls(calls).length;
    fireEvent.change(screen.getByLabelText("Dari"), { target: { value: "2999-01-01" } });
    expect(await screen.findByText("Tanggal mulai harus sebelum atau sama dengan tanggal akhir.")).toBeTruthy();
    expect(ganttUrls(calls).length).toBe(before);
  });
});
