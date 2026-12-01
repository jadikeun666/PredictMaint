import type { StockMovementMovementType } from "../generated/enums";

export const isLow = (onHand: number, reorderPoint: number) => onHand < reorderPoint;

// ISSUE hanya diterbitkan sistem (penyelesaian Work Order); backend menolaknya di endpoint ini.
export const MOVEMENT_KINDS = ["RECEIPT", "ADJUSTMENT"] as const satisfies readonly StockMovementMovementType[];
export type MovementKind = (typeof MOVEMENT_KINDS)[number];

const INT_MAX = 2_147_483_647;
const isInt = (s: string) => /^[+-]?\d+$/.test(s);
const nonNegInt = (s: string) => /^\d+$/.test(s.trim()) && Number(s) <= INT_MAX;

export interface MovementBody { movement_type: MovementKind; quantity: number; reason?: string }
export function validateMovement(kind: MovementKind, qty: string, reason: string): { error: string } | { body: MovementBody } {
  const q = qty.trim(), r = reason.trim();
  if (q === "") return { error: "Jumlah wajib diisi." };
  if (!isInt(q)) return { error: "Jumlah harus bilangan bulat." };
  const n = Number(q);
  if (Math.abs(n) > INT_MAX) return { error: "Jumlah terlalu besar." };
  if (kind === "RECEIPT" && n <= 0) return { error: "Jumlah penerimaan harus bilangan bulat positif." };
  if (kind === "ADJUSTMENT") {
    if (n === 0) return { error: "Jumlah penyesuaian tidak boleh nol." }; // shortcut: nol ditolak di klien padahal backend tidak mengaturnya, hapus pemeriksaan ini bila backend menolak atau menerima nol secara eksplisit
    if (r === "") return { error: "Alasan penyesuaian wajib diisi." };
  }
  return { body: { movement_type: kind, quantity: n, ...(r ? { reason: r } : {}) } };
}

export interface PartForm { sku: string; name: string; quantity_on_hand: string; reorder_point: string; reorder_quantity: string; unit_cost: string; supplier: string }
export const EMPTY_PART_FORM: PartForm = { sku: "", name: "", quantity_on_hand: "0", reorder_point: "0", reorder_quantity: "1", unit_cost: "", supplier: "" };

export function buildPartBody(f: PartForm, mode: "create" | "edit"): { error: string } | { body: Record<string, unknown> } {
  const sku = f.sku.trim(), name = f.name.trim(), cost = f.unit_cost.trim(), supplier = f.supplier.trim();
  if (!sku) return { error: "SKU wajib diisi." };
  if (!name) return { error: "Nama wajib diisi." };
  if (mode === "create" && !nonNegInt(f.quantity_on_hand)) return { error: "Stok awal harus bilangan bulat tidak negatif." };
  if (!nonNegInt(f.reorder_point)) return { error: "Titik pesan ulang harus bilangan bulat tidak negatif." };
  if (!nonNegInt(f.reorder_quantity)) return { error: "Jumlah pesan ulang harus bilangan bulat tidak negatif." };
  if (cost !== "" && !/^\d+(\.\d{1,2})?$/.test(cost)) return { error: "Harga satuan harus angka non-negatif dengan maksimal 2 desimal." };
  return {
    body: {
      sku, name,
      ...(mode === "create" ? { quantity_on_hand: Number(f.quantity_on_hand) } : {}),
      reorder_point: Number(f.reorder_point), reorder_quantity: Number(f.reorder_quantity),
      unit_cost: cost === "" ? null : cost, supplier: supplier === "" ? null : supplier,
    },
  };
}
