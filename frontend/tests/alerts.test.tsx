import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthContext } from "../src/auth/auth";
import AlertsPage from "../src/pages/Alerts";
import type { User } from "../src/api/types";
import type { UserRole } from "../src/generated/enums";
import { fakeRes, mockFetch, page, type Call } from "./helpers";

afterEach(() => vi.unstubAllGlobals());

const alert = { id: "a1", bearing: "b1", spare_part: null, alert_type: "SENSOR_OFFLINE", severity: "HIGH", related_prediction: null,
  triggered_at: "2026-11-12T06:00:00Z", last_seen_at: "2026-11-17T15:00:00Z", resolved_at: null, resolved_by: null };
const routes = (alerts: unknown[]) => (c: Call) => {
  if (c.url.startsWith("/api/v1/alerts/a1/resolve/")) return fakeRes(200, {});
  if (c.url.startsWith("/api/v1/alerts/")) return fakeRes(200, page(alerts));
  if (c.url.startsWith("/api/v1/machines/")) return fakeRes(200, page([{ id: "m1", name: "IMS Set 1" }]));
  if (c.url.startsWith("/api/v1/bearings/")) return fakeRes(200, page([{ id: "b1", machine: "m1", position_label: "bearing-1" }]));
  return fakeRes(200, page([]));
};
const user = (role: UserRole): User => ({ id: "u", username: "t", email: "", first_name: "", last_name: "", role, is_active: true, date_joined: "" });
function renderAs(role: UserRole) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <AuthContext.Provider value={{ user: user(role), loading: false, login: async () => {}, logout: () => {} }}>
        <AlertsPage />
      </AuthContext.Provider>
    </QueryClientProvider>);
}

describe("halaman Alert", () => {
  it("menampilkan objek, severity, dan meminta hanya alert aktif", async () => {
    const calls = mockFetch(routes([alert]));
    renderAs("ENGINEER");
    expect(await screen.findByText("IMS Set 1 / bearing-1")).toBeTruthy();
    expect(screen.getByText("HIGH")).toBeTruthy();
    expect(calls.find((c) => c.url.startsWith("/api/v1/alerts/?"))?.url).toContain("resolved=false");
  });

  it.each([["ENGINEER", true], ["ADMIN", true], ["TECHNICIAN", false], ["VIEWER", false]] as const)(
    "%s melihat tombol Selesaikan: %s", async (role, shown) => {
      mockFetch(routes([alert]));
      renderAs(role);
      await screen.findByText("IMS Set 1 / bearing-1");
      expect(!!screen.queryByRole("button", { name: "Selesaikan" })).toBe(shown);
    });

  it("klik Selesaikan mengirim POST ke resolve/", async () => {
    const calls = mockFetch(routes([alert]));
    renderAs("ENGINEER");
    fireEvent.click(await screen.findByRole("button", { name: "Selesaikan" }));
    await waitFor(() => expect(calls.some((c) => c.method === "POST" && c.url === "/api/v1/alerts/a1/resolve/")).toBe(true));
    await waitFor(() => expect(calls.filter((c) => c.method === "GET" && c.url.startsWith("/api/v1/alerts/?")).length).toBeGreaterThan(1));
  });

  it("keadaan kosong ditampilkan jujur", async () => {
    mockFetch(routes([]));
    renderAs("VIEWER");
    expect(await screen.findByText("Tidak ada alert aktif.")).toBeTruthy();
  });

  it("galat server ditampilkan dengan opsi coba lagi", async () => {
    mockFetch((c) => c.url.startsWith("/api/v1/alerts/") ? fakeRes(500, { code: "server_error", detail: "boom" }) : fakeRes(200, page([])));
    renderAs("VIEWER");
    expect(await screen.findByText(/boom/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Coba lagi" })).toBeTruthy();
  });
});
