export interface Geometry { left: number; width: number; clipStart: boolean; clipEnd: boolean }

export function barGeometry(s: number, e: number, rs: number, re: number): Geometry | null {
  if (e <= rs || s >= re) return null;
  const span = re - rs, cs = Math.max(s, rs), ce = Math.min(e, re);
  return { left: ((cs - rs) / span) * 100, width: Math.max(((ce - cs) / span) * 100, 0.4), clipStart: s < rs, clipEnd: e > re };
}

// Lajur vertikal per bar; menempel (akhir == awal) memakai lajur yang sama karena bukan konflik.
export function assignLanes(items: { start: number; end: number }[]): number[] {
  const order = items.map((_, i) => i).sort((a, b) => items[a].start - items[b].start || items[a].end - items[b].end);
  const laneEnd: number[] = [];
  const lane = new Array<number>(items.length).fill(0);
  for (const i of order) {
    let l = laneEnd.findIndex((end) => end <= items[i].start);
    if (l < 0) { l = laneEnd.length; laneEnd.push(0); }
    laneEnd[l] = items[i].end;
    lane[i] = l;
  }
  return lane;
}

export function ticks(rs: number, re: number, max = 12): number[] {
  const step = Math.max(1, Math.ceil((re - rs) / 86_400_000 / max));
  const d = new Date(rs);
  d.setHours(0, 0, 0, 0);
  if (d.getTime() < rs) d.setDate(d.getDate() + 1);
  const out: number[] = [];
  while (d.getTime() < re) { out.push(d.getTime()); d.setDate(d.getDate() + step); }
  return out;
}

const p2 = (n: number) => String(n).padStart(2, "0");
export const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}`;
};
export const fromLocalInput = (v: string) => new Date(v).toISOString();
export const toDateInput = (ms: number) => toLocalInput(new Date(ms).toISOString()).slice(0, 10);

// Tanggal akhir inklusif (UI) -> batas akhir eksklusif (API).
export function rangeIso(startDate: string, endDate: string) {
  const e = new Date(`${endDate}T00:00`);
  e.setDate(e.getDate() + 1);
  return { start: new Date(`${startDate}T00:00`).toISOString(), end: e.toISOString() };
}
