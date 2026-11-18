import { describe, it, expect } from "vitest";
import * as E from "../src/generated/enums";

describe("enum dihasilkan dari model Django (engineering-rules: satu sumber)", () => {
  it("prioritas Work Order berurutan LOW < MEDIUM < HIGH < URGENT (gantt.md section 3)", () => {
    expect([...E.WorkOrderPriority]).toEqual(["LOW", "MEDIUM", "HIGH", "URGENT"]);
  });
  it("severity alert berurutan INFO < WARNING < HIGH < CRITICAL (database.md)", () => {
    expect([...E.AlertSeverity]).toEqual(["INFO", "WARNING", "HIGH", "CRITICAL"]);
  });
  it("status Work Order sesuai state machine scheduling.md section 4", () => {
    expect([...E.WorkOrderStatus].sort()).toEqual(["CANCELLED", "COMPLETED", "DRAFT", "IN_PROGRESS", "SCHEDULED"]);
  });
  it("role pengguna sesuai database.md", () => {
    expect([...E.UserRole].sort()).toEqual(["ADMIN", "ENGINEER", "TECHNICIAN", "VIEWER"]);
  });
});
