import type { Lookups } from "../api/lookups";

export function bearingLabel(id: string, l?: Lookups): string {
  const b = l?.bearings.get(id), m = b && l?.machines.get(b.machine);
  return b && m ? `${m.name} / ${b.position_label}` : `bearing ${id.slice(0, 8)}`;
}
