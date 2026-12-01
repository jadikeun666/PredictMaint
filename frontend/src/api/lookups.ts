import { fetchAll } from "./client";
import type { Bearing, Machine, SparePart } from "./types";

const byId = <T extends { id: string }>(xs: T[]) => new Map(xs.map((x) => [x.id, x]));

export async function loadLookups() {
  const [machines, bearings, parts] = await Promise.all([
    fetchAll<Machine>("/api/v1/machines/"), fetchAll<Bearing>("/api/v1/bearings/"), fetchAll<SparePart>("/api/v1/spare-parts/"),
  ]);
  return { machines: byId(machines), bearings: byId(bearings), parts: byId(parts) };
}
export type Lookups = Awaited<ReturnType<typeof loadLookups>>;
