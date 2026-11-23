import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Stamp } from "../src/pages/Dashboard";
import type { Prediction } from "../src/api/types";

const pred: Prediction = { id: "p", window: "w", bearing: "b1", prediction_type: "CLASSIFICATION", fault_class: "HEALTHY", classification_confidence: "0.900",
  predicted_rul_hours: null, rul_confidence_band_low_hours: null, rul_confidence_band_high_hours: null, model_version: "rf-baseline-cwru-v1.1", predicted_at: "2026-11-20T11:01:00Z" };

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(Date.parse("2026-11-20T12:00:00Z")); });
afterEach(() => vi.useRealTimers());

describe("Stamp: penanda data lama ikut waktu tanpa data baru", () => {
  it("prediksi berumur 59 menit menjadi 'Data lama' setelah dua menit berlalu, tanpa render ulang dari luar", () => {
    const { container } = render(<Stamp p={pred} />);
    const el = () => container.querySelector(".stamp")!;
    expect(el().getAttribute("data-stale")).toBe("false");
    expect(el().textContent).toContain("59 menit lalu");
    act(() => { vi.advanceTimersByTime(2 * 60_000); });
    expect(el().getAttribute("data-stale")).toBe("true");
    expect(el().textContent).toContain("Data lama");
    expect(el().textContent).toContain("1 jam lalu");
  });
});
