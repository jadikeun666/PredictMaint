import { describe, expect, it } from "vitest";
import { NAV, navFor } from "../src/nav";
import { canResolveAlert } from "../src/auth/permissions";

const ROLES = ["ADMIN", "ENGINEER", "TECHNICIAN", "VIEWER"] as const;

describe("menu dan izin per role", () => {
  it("menu Admin tampil hanya untuk ADMIN", () => {
    expect(navFor("ADMIN").some((n) => n.path === "/admin")).toBe(true);
    for (const r of ["ENGINEER", "TECHNICIAN", "VIEWER"] as const) expect(navFor(r).some((n) => n.path === "/admin")).toBe(false);
  });
  it("halaman Admin hanya untuk ADMIN", () => {
    expect(NAV.find((n) => n.path === "/admin")?.roles).toEqual(["ADMIN"]);
  });
  it.each(ROLES)("%s melihat Alert, dan hanya halaman yang sudah dibangun", (r) => {
    expect(navFor(r).some((n) => n.path === "/alerts")).toBe(true);
    expect(navFor(r).every((n) => n.built)).toBe(true);
  });
  it.each([["ADMIN", true], ["ENGINEER", true], ["TECHNICIAN", false], ["VIEWER", false]] as const)(
    "%s boleh resolve alert: %s", (r, ok) => expect(canResolveAlert(r)).toBe(ok));
});
