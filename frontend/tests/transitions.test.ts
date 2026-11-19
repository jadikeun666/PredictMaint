import { describe, expect, it } from "vitest";
import * as E from "../src/generated/enums";
import { availableTransitions, TRANSITIONS } from "../src/lib/transitions";

const labels = (s: Parameters<typeof availableTransitions>[0], r: Parameters<typeof availableTransitions>[1]) =>
  availableTransitions(s, r).map((t) => t.label).sort();

describe("transisi Work Order per status dan role", () => {
  it("ENGINEER dan ADMIN: semua aksi yang sah", () => {
    for (const r of ["ENGINEER", "ADMIN"] as const) {
      expect(labels("DRAFT", r)).toEqual(["Batalkan", "Jadwalkan"]);
      expect(labels("SCHEDULED", r)).toEqual(["Batalkan", "Mulai"]);
      expect(labels("IN_PROGRESS", r)).toEqual(["Batalkan", "Selesaikan"]);
    }
  });
  it("TECHNICIAN hanya Mulai dan Selesaikan, tidak boleh membatalkan", () => {
    expect(labels("DRAFT", "TECHNICIAN")).toEqual([]);
    expect(labels("SCHEDULED", "TECHNICIAN")).toEqual(["Mulai"]);
    expect(labels("IN_PROGRESS", "TECHNICIAN")).toEqual(["Selesaikan"]);
  });
  it("VIEWER tidak punya aksi; status akhir tidak punya aksi untuk siapa pun", () => {
    for (const s of E.WorkOrderStatus) expect(labels(s, "VIEWER")).toEqual([]);
    for (const r of E.UserRole) { expect(labels("COMPLETED", r)).toEqual([]); expect(labels("CANCELLED", r)).toEqual([]); }
  });
  it("hanya Jadwalkan dan Batalkan-saat-berjalan yang meminta input", () => {
    const needs = TRANSITIONS.filter((t) => t.needs).map((t) => `${t.from}>${t.to}:${t.needs}`).sort();
    expect(needs).toEqual(["DRAFT>SCHEDULED:schedule", "IN_PROGRESS>CANCELLED:notes"]);
  });
});
