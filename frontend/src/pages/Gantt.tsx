import { useQuery } from "@tanstack/react-query";
import { useState, type CSSProperties } from "react";
import { Link } from "react-router";
import { ApiError, request } from "../api/client";
import { loadLookups } from "../api/lookups";
import type { Gantt, GanttBar } from "../api/types";
import { WorkOrderPriority, type WorkOrderStatus } from "../generated/enums";
import { fmtUtc } from "../lib/format";
import { assignLanes, barGeometry, rangeIso, ticks, toDateInput } from "../lib/gantt";
import { PRIORITY_CLASS } from "../lib/labels";
import { Icon } from "../components/Icon";

// Backend hanya menerima dua status ini untuk Gantt (gantt.md section 2).
const GANTT_STATUSES = ["SCHEDULED", "IN_PROGRESS"] as const satisfies readonly WorkOrderStatus[];
const fmtDay = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short" });
const toggle = (xs: string[], v: string) => (xs.includes(v) ? xs.filter((x) => x !== v) : [...xs, v]);

function Checks({ legend, options, value, set }: { legend: string; options: { id: string; label: string }[]; value: string[]; set: (v: string[]) => void }) {
  return (
    <fieldset className="filters"><legend>{legend}</legend>
      {options.map((o) => <label key={o.id} className="inline"><input type="checkbox" checked={value.includes(o.id)} onChange={() => set(toggle(value, o.id))} />{o.label}</label>)}
    </fieldset>
  );
}

function MachineRow({ name, criticality, bars, rs, re }: { name: string; criticality: string; bars: GanttBar[]; rs: number; re: number }) {
  const lanes = assignLanes(bars.map((b) => ({ start: Date.parse(b.scheduled_start), end: Date.parse(b.scheduled_end) })));
  const count = Math.max(1, ...lanes.map((l) => l + 1));
  const now = Date.now();
  return (
    <div className="gantt-row">
      <div className="gantt-label"><strong>{name}</strong><span className="muted">kritikalitas {criticality}</span></div>
      <div className="gantt-track" style={{ "--lanes": count } as CSSProperties}>
        {now >= rs && now < re && <div className="gantt-now" style={{ left: `${((now - rs) / (re - rs)) * 100}%` }} title="Sekarang" />}
        {bars.length === 0 && <span className="muted gantt-empty">Tidak ada pekerjaan terjadwal dalam rentang ini.</span>}
        {bars.map((b, i) => {
          const g = barGeometry(Date.parse(b.scheduled_start), Date.parse(b.scheduled_end), rs, re);
          if (!g) return null;
          const n = b.conflicts_with.length;
          const detail = `${b.label} · ${b.status} · ${b.priority} · ${fmtUtc(b.scheduled_start)} – ${fmtUtc(b.scheduled_end)}${b.in_conflict ? ` · bentrok dengan ${n} pekerjaan lain` : ""}`;
          return (
            <Link key={b.id} to={`/work-orders?wo=${b.id}`} className={`gantt-bar ${PRIORITY_CLASS[b.priority]}`} data-conflict={b.in_conflict} data-lane={lanes[i]}
              style={{ left: `${g.left}%`, width: `${g.width}%`, "--lane": lanes[i] } as CSSProperties} title={detail} aria-label={detail}>
              {g.clipStart && <span aria-hidden="true"><Icon name="left" /> </span>}{b.in_conflict && <span aria-hidden="true"><Icon name="warn" /> </span>}{b.label}{g.clipEnd && <span aria-hidden="true"> <Icon name="right" /></span>}
            </Link>
          );
        })}
      </div>
    </div>
  );
}

export default function GanttPage() {
  const lookups = useQuery({ queryKey: ["lookup"], queryFn: loadLookups, staleTime: 5 * 60_000 });
  const day = 86_400_000;
  const [range, setRange] = useState(() => ({ start: toDateInput(Date.now()), end: toDateInput(Date.now() + 13 * day) }));
  const [machines, setMachines] = useState<string[]>([]);
  const [priorities, setPriorities] = useState<string[]>([]);
  const [statuses, setStatuses] = useState<string[]>([]);
  const valid = range.start !== "" && range.end !== "" && range.start <= range.end;
  const iso = valid ? rangeIso(range.start, range.end) : null;
  const q = useQuery({
    queryKey: ["gantt", iso, machines, priorities, statuses], enabled: iso !== null,
    queryFn: () => {
      const p = new URLSearchParams({ start: iso!.start, end: iso!.end });
      if (machines.length) p.set("machine", machines.join(","));
      if (priorities.length) p.set("priority", priorities.join(","));
      if (statuses.length) p.set("status", statuses.join(","));
      return request<Gantt>(`/api/v1/gantt/?${p}`);
    },
  });
  const d = q.data, rs = d ? Date.parse(d.range.start) : 0, re = d ? Date.parse(d.range.end) : 0;
  const machineOpts = lookups.data ? [...lookups.data.machines.values()].map((m) => ({ id: m.id, label: m.name })) : [];
  const preset = (back: number) => setRange({ start: toDateInput(Date.now() - back * day), end: toDateInput(Date.now() + 13 * day) });

  return (
    <section className="page wide">
      <div className="page-head"><h1>Jadwal perawatan</h1><span className="muted">Hanya SCHEDULED dan IN_PROGRESS; DRAFT belum punya jadwal pasti.</span></div>
      <div className="toolbar">
        <label className="inline">Dari<input type="date" value={range.start} onChange={(e) => setRange({ ...range, start: e.target.value })} /></label>
        <label className="inline">Sampai<input type="date" value={range.end} onChange={(e) => setRange({ ...range, end: e.target.value })} /></label>
        <button className="btn ghost" onClick={() => preset(0)}>14 hari ke depan</button>
        <button className="btn ghost" onClick={() => preset(90)}>Termasuk 90 hari terakhir</button>
      </div>
      <div className="toolbar">
        <Checks legend="Mesin" options={machineOpts} value={machines} set={setMachines} />
        <Checks legend="Prioritas" options={WorkOrderPriority.map((p) => ({ id: p, label: p }))} value={priorities} set={setPriorities} />
        <Checks legend="Status" options={GANTT_STATUSES.map((s) => ({ id: s, label: s }))} value={statuses} set={setStatuses} />
      </div>
      {!valid && <p role="alert">Tanggal mulai harus sebelum atau sama dengan tanggal akhir.</p>}
      {valid && q.isPending && <p className="muted">Memuat…</p>}
      {q.isError && <p role="alert">Gagal memuat jadwal: {q.error instanceof ApiError ? q.error.detail : "galat jaringan"} <button className="btn ghost" onClick={() => void q.refetch()}>Coba lagi</button></p>}
      {d && (
        <div className="card gantt">
          <div className="gantt-row"><div /><div className="gantt-track axis">
            {ticks(rs, re).map((t) => <span key={t} className="gantt-tick tabular" style={{ left: `${((t - rs) / (re - rs)) * 100}%` }}>{fmtDay.format(t)}</span>)}
          </div></div>
          {d.machines.map((m) => <MachineRow key={m.id} name={m.name} criticality={m.criticality} bars={m.work_orders} rs={rs} re={re} />)}
        </div>
      )}
      <ul className="legend" aria-label="Legenda prioritas">
        {WorkOrderPriority.map((p) => <li key={p}><span className={`swatch ${PRIORITY_CLASS[p]}`} aria-hidden="true" />{p}</li>)}
      </ul>
      <p className="muted"><Icon name="warn" /> + garis putus-putus = bentrok (jadwal beririsan pada mesin yang sama). Konflik dihitung terhadap semua pekerjaan terjadwal di mesin itu, tidak terpengaruh filter. Bar yang menempel bukan konflik.</p>
    </section>
  );
}
