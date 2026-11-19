import type { UserRole } from "../generated/enums";

export const canResolveAlert = (role: UserRole) => role === "ENGINEER" || role === "ADMIN";
export const canMoveStock = (role: UserRole) => role === "ENGINEER" || role === "ADMIN";
export const canManageParts = (role: UserRole) => role === "ADMIN";
export const canRequestExport = (role: UserRole) => role === "ENGINEER" || role === "ADMIN"; // api.md; berbeda dari exports.md section 5 (keputusan terbuka)
export const canAdminister = (role: UserRole) => role === "ADMIN";
