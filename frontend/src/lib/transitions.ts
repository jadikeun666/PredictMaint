import type { UserRole, WorkOrderStatus } from "../generated/enums";

export interface Transition {
  from: WorkOrderStatus; to: WorkOrderStatus; roles: readonly UserRole[];
  needs: "schedule" | "notes" | null; label: string; effect: string;
}
const EA = ["ENGINEER", "ADMIN"] as const;
const TEA = ["TECHNICIAN", "ENGINEER", "ADMIN"] as const;

// Cermin tabel TRANSITIONS backend (scheduling.md section 4); dicocokkan otomatis oleh scripts/check-transitions.mjs. Backend tetap pemutus.
export const TRANSITIONS: readonly Transition[] = [
  { from: "DRAFT", to: "SCHEDULED", roles: EA, needs: "schedule", label: "Jadwalkan", effect: "Menyimpan jadwal dan mereservasi stok suku cadang (reservasi bukan pengeluaran fisik)." },
  { from: "DRAFT", to: "CANCELLED", roles: EA, needs: null, label: "Batalkan", effect: "Membatalkan draft; reservasi stok (jika ada) dilepas." },
  { from: "SCHEDULED", to: "CANCELLED", roles: EA, needs: null, label: "Batalkan", effect: "Membatalkan pekerjaan terjadwal; reservasi stok dilepas." },
  { from: "SCHEDULED", to: "IN_PROGRESS", roles: TEA, needs: null, label: "Mulai", effect: "Mencatat waktu mulai aktual." },
  { from: "IN_PROGRESS", to: "COMPLETED", roles: TEA, needs: null, label: "Selesaikan", effect: "Mencatat waktu selesai, mengeluarkan stok suku cadang yang direservasi (ISSUE), dan menyelesaikan alert terkait." },
  { from: "IN_PROGRESS", to: "CANCELLED", roles: EA, needs: "notes", label: "Batalkan", effect: "Membatalkan pekerjaan yang sedang berjalan; reservasi stok dilepas." },
];
export const availableTransitions = (status: WorkOrderStatus, role: UserRole) =>
  TRANSITIONS.filter((t) => t.from === status && t.roles.includes(role));
