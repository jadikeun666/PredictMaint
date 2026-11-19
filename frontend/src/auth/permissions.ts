import type { UserRole } from "../generated/enums";

export const canResolveAlert = (role: UserRole) => role === "ENGINEER" || role === "ADMIN";
export const canMoveStock = (role: UserRole) => role === "ENGINEER" || role === "ADMIN";
export const canManageParts = (role: UserRole) => role === "ADMIN";
