import type { UserRole } from "../generated/enums";

export const canResolveAlert = (role: UserRole) => role === "ENGINEER" || role === "ADMIN";
