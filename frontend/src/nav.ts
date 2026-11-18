import type { UserRole } from "./generated/enums";

export interface NavItem { path: string; label: string; roles: readonly UserRole[]; built: boolean }
const ALL = ["ADMIN", "ENGINEER", "TECHNICIAN", "VIEWER"] as const satisfies readonly UserRole[];

export const NAV: NavItem[] = [
  { path: "/dashboard", label: "Dashboard", roles: ALL, built: false },
  { path: "/alerts", label: "Alert", roles: ALL, built: true },
  { path: "/work-orders", label: "Work Order", roles: ALL, built: false },
  { path: "/gantt", label: "Jadwal", roles: ALL, built: false },
  { path: "/inventory", label: "Inventory", roles: ALL, built: false },
  { path: "/exports", label: "Ekspor", roles: ALL, built: false },
  { path: "/admin", label: "Admin", roles: ["ADMIN"], built: false },
];
export const navFor = (role: UserRole) => NAV.filter((n) => n.built && n.roles.includes(role));
