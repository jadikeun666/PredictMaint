import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import DashboardPage from "../src/pages/Dashboard";
import { fakeRes, mockFetch, page, type Call } from "./helpers";

afterEach(() => vi.unstubAllGlobals());

const machine = { id: "m1", name: "IMS Set 1" };
const bearing = (id: string, label: string, over: object = {}) => ({ id, machine: "m1", position_label: label, bearing_model: "Rexnord ZA-2115", status: "ACTIVE", ...over });
const pred = (over: object = {}) => ({ id: "p", window: "w", bearing: "b1", prediction_type: "CLASSIFICATION", fault_class: "HEALTHY", classification_confidence: "0.900",
  predicted_rul_hours: null, rul_confidence_band_low_hours: null, rul_confidence_band_high_hours: null, model_version: "rf-baseline-cwru-v1.1", predicted_at: "2026-11-10T01:41:03Z", ...over });
const rul = (over: object = {}) => pred({ prediction_type: "RUL", fault_class: null, classification_confidence: null, predicted_rul_hours: "120.50",
  rul_confidence_band_low_hours: "0.00", rul_confidence_band_high_hours: "303.94", model_version: "lstm-rul-ims-v1.0", ...over });
const alert = (id: string, bearingId: string) => ({ id, bearing: bearingId, spare_part: null, alert_type: "SENSOR_OFFLINE", severity: "HIGH", related_prediction: null,
  triggered_at: "2026-11-12T06:00:00Z", last_seen_at: "2026-11-17T15:00:00Z", resolved_at: null, resolved_by: null });

interface Setup { bearings: unknown[]; cls?: Record<string, unknown>; rul?: Record<string, unknown>; alerts?: unknown[] }
const routes = (o: Setup) => (c: Call) => {
  const u = c.url;
  if (u.startsWith("/api/v1/machines/")) return fakeRes(200, page([machine]));
  if (u.startsWith("/api/v1/bearings/")) return fakeRes(200, page(o.bearings));
  if (u.startsWith("/api/v1/spare-parts/")) return fakeRes(200, page([]));
  if (u.startsWith("/api/v1/alerts/")) return fakeRes(200, page(o.alerts ?? []));
  if (u.startsWith("/api/v1/predictions/")) {
    const q = new URLSearchParams(u.split("?")[1]);
    const src = q.get("prediction_type") === "RUL" ? o.rul : o.cls;
    const hit = src?.[q.get("bearing") ?? ""];
    return fakeRes(200, page(hit ? [hit] : []));
  }
  return fakeRes(404, {});
};
function renderPage(o: Setup) {
  mockFetch(routes(o));
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><MemoryRouter><DashboardPage /></MemoryRouter></QueryClientProvider>);
}

describe("dashboard", () => {
  it("satu kartu per bearing aktif; bearing RETIRED disembunyikan dan dilaporkan", async () => {
    renderPage({ bearings: [bearing("b1", "bearing-1"), bearing("b2", "bearing-2"), bearing("b3", "bearing-3", { status: "RETIRED" })] });
    expect(await screen.findByText("IMS Set 1 / bearing-1")).toBeTruthy();
    expect(screen.getByText("IMS Set 1 / bearing-2")).toBeTruthy();
    expect(screen.queryByText("IMS Set 1 / bearing-3")).toBeNull();
    expect(screen.getByText(/1 bearing RETIRED disembunyikan/)).toBeTruthy();
  });

  it("menampilkan klasifikasi dan RUL terakhir apa adanya", async () => {
    renderPage({ bearings: [bearing("b1", "bearing-1")], cls: { b1: pred() }, rul: { b1: rul() } });
    expect(await screen.findByText("HEALTHY")).toBeTruthy();
    expect(screen.getByText(/keyakinan 0\.900/)).toBeTruthy();
    expect(screen.getByText(/120\.50 jam/)).toBeTruthy();
    expect(screen.getByText(/pita 0\.00.303\.94 jam/)).toBeTruthy();
    expect(screen.getByText(/alert RUL dimatikan/)).toBeTruthy();
  });

  it("UNKNOWN berkeyakinan >= 0,6 ditandai ditolak penjaga; UNKNOWN < 0,6 tidak", async () => {
    renderPage({ bearings: [bearing("b1", "bearing-1"), bearing("b2", "bearing-2")],
      cls: { b1: pred({ fault_class: "UNKNOWN", classification_confidence: "0.775" }), b2: pred({ bearing: "b2", fault_class: "UNKNOWN", classification_confidence: "0.400" }) } });
    await screen.findByText(/keyakinan 0\.775/);
    expect(screen.getAllByText(/ditolak penjaga provenance/)).toHaveLength(1);
  });

  it("tanpa baris RUL: pesan jujur, bukan nilai sentinel", async () => {
    renderPage({ bearings: [bearing("b1", "bearing-1")], cls: { b1: pred() } });
    expect(await screen.findByText(/belum ada prediksi RUL/)).toBeTruthy();
  });

  it("menandai data lama saja", async () => {
    renderPage({ bearings: [bearing("b1", "bearing-1")], cls: { b1: pred({ predicted_at: new Date().toISOString() }) }, rul: { b1: rul() } });
    await screen.findByText(/120\.50 jam/);
    const stale = document.querySelectorAll('[data-stale="true"]');
    expect(stale).toHaveLength(1);
    expect(stale[0].textContent).toContain("lstm-rul-ims-v1.0");
  });

  it("menghitung alert aktif per bearing", async () => {
    renderPage({ bearings: [bearing("b1", "bearing-1"), bearing("b2", "bearing-2")], alerts: [alert("a1", "b1"), alert("a2", "b1")] });
    await screen.findByText("IMS Set 1 / bearing-1");
    await vi.waitFor(() => expect(screen.getByTestId("alerts-b1").textContent).toContain("2"));
    expect(screen.getByTestId("alerts-b2").textContent).toContain("0");
  });

  it("penjelasan penolakan penjaga terbaca tanpa hover: ada di dalam <details>, bukan atribut title", async () => {
    renderPage({ bearings: [bearing("b1", "bearing-1")], cls: { b1: pred({ fault_class: "UNKNOWN", classification_confidence: "0.775" }) } });
    const hint = await screen.findByText(/dipetakan ke UNKNOWN/);
    expect(hint.closest("details")).not.toBeNull();
    expect(document.querySelector('[title*="dipetakan ke UNKNOWN"]')).toBeNull();
  });

  it("banner: semua prediksi basi -> satu banner dengan umur data terbaru", async () => {
    renderPage({ bearings: [bearing("b1", "bearing-1"), bearing("b2", "bearing-2")],
      cls: { b1: pred({ predicted_at: "2026-11-10T01:41:03Z" }), b2: pred({ bearing: "b2", predicted_at: "2026-11-09T01:00:00Z" }) },
      rul: { b1: rul({ predicted_at: "2026-11-10T01:40:00Z" }) } });
    const banner = await screen.findByTestId("stale-banner");
    expect(banner.textContent).toContain("Semua prediksi berumur lebih dari 1 jam");
    expect(banner.textContent).toContain("hari lalu");
    expect(screen.getAllByTestId("stale-banner")).toHaveLength(1);
  });

  it("tanpa banner bila ada prediksi segar", async () => {
    renderPage({ bearings: [bearing("b1", "bearing-1")], cls: { b1: pred({ predicted_at: new Date().toISOString() }) }, rul: { b1: rul() } });
    await screen.findByText(/keyakinan 0\.900/);
    await screen.findByText(/120\.50 jam/);
    expect(screen.queryByTestId("stale-banner")).toBeNull();
  });

  it("tanpa banner bila belum ada prediksi sama sekali (kartu sudah menjelaskan)", async () => {
    renderPage({ bearings: [bearing("b1", "bearing-1")] });
    await screen.findAllByText(/belum ada prediksi/);
    expect(screen.queryByTestId("stale-banner")).toBeNull();
  });

  it("panel Cara membaca memuat batas domain model RUL satu kali, bukan di tiap kartu", async () => {
    renderPage({ bearings: [bearing("b1", "bearing-1"), bearing("b2", "bearing-2")], cls: { b1: pred() }, rul: { b1: rul(), b2: rul({ bearing: "b2" }) } });
    await screen.findAllByText(/120\.50 jam/);
    const hint = screen.getByText(/dilatih hanya pada data run-to-failure IMS/);
    expect(hint.closest("details")).not.toBeNull();
    expect(screen.queryByText(/Informasi saja:/)).toBeNull();
    expect(screen.getAllByText("informasi saja")).toHaveLength(2);
  });

  it("RPM dan status sensor tertulis tidak tersedia", async () => {
    renderPage({ bearings: [bearing("b1", "bearing-1")] });
    const label = await screen.findByText("RPM · status sensor");
    expect(label.nextElementSibling?.textContent).toContain("tidak tersedia");
  });

  it("keadaan kosong", async () => {
    renderPage({ bearings: [] });
    expect(await screen.findByText("Belum ada bearing terdaftar.")).toBeTruthy();
  });
});
