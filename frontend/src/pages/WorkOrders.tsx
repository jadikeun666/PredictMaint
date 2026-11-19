import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import { ApiError, cursorOf, request } from "../api/client";
import { loadLookups } from "../api/lookups";
import type { Page, WorkOrder } from "../api/types";
import { useAuth } from "../auth/auth";
import { Time } from "../components/Time";
import { fromLocalInput, toLocalInput } from "../lib/gantt";
import { PRIORITY_CLASS, STATUS_CLASS } from "../lib/labels";
import { bearingLabel } from "../lib/objects";
import { availableTransitions, type Transition } from "../lib/transitions";

const errText = (e: unknown) => {
  if (!(e instanceof ApiError)) return "galat jaringan";
  const f = Object.entries(e.errors ?? {}).map(([k, v]) => `${k}: ${v.join(", ")}`).join("; ");
  return f ? `${e.detail} (${f})` : e.detail;
};

function TransitionPanel({ wo, t, onClose }: { wo: WorkOrder; t: Transition; onClose: () => void }) {
  const qc = useQueryClient();
  const [start, setStart] = useState(wo.scheduled_start ? toLocalInput(wo.scheduled_start) : "");
  const [end, setEnd] = useState(wo.scheduled_end ? toLocalInput(wo.scheduled_end) : "");
  const [notes, setNotes] = useState("");
  const [localErr, setLocalErr] = useState<string | null>(null);
  const m = useMutation({
    mutationFn: (body: Record<string, string>) => request(`/api/v1/work-orders/${wo.id}/transition/`, { method: "POST", body }),
    onSuccess: onClose,
    onSettled: () => { for (const k of ["work-orders", "gantt", "alerts"]) void qc.invalidateQueries({ queryKey: [k] }); },
  });
  function confirm() {
    setLocalErr(null);
    const body: Record<string, string> = { to_status: t.to };
    if (t.needs === "schedule") {
      if (!start || !end) { setLocalErr("Awal dan akhir jadwal wajib diisi."); return; }
      const s = fromLocalInput(start), e = fromLocalInput(end);
      if (Date.parse(e) <= Date.parse(s)) { setLocalErr("Akhir jadwal harus setelah awal."); return; }
      body.scheduled_start = s; body.scheduled_end = e;
    }
    if (t.needs === "notes") {
      if (!notes.trim()) { setLocalErr("Catatan pembatalan wajib diisi."); return; }
      body.notes = notes.trim();
    }
    m.mutate(body);
  }
  const past = t.needs === "schedule" && start !== "" && Date.parse(start) < Date.now();
  return (
    <div className="card pad panel" role="region" aria-label="Konfirmasi transisi">
      <h2>{t.label}: {wo.status} → {t.to}</h2>
      <p className="muted">{t.effect}</p>
      {t.needs === "schedule" && (
        <>
          <label>Awal jadwal<input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} /></label>
          <label>Akhir jadwal<input type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} /></label>
          {past && <p className="note">Jadwal berada di masa lalu (saran sistem dihitung saat draft dibuat). Backend tidak menolaknya; periksa sebelum menjadwalkan.</p>}
        </>
      )}
      {t.needs === "notes" && <label>Catatan pembatalan<textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} /></label>}
      {localErr && <p role="alert">{localErr}</p>}
      {m.isError && <p role="alert">Gagal: {errText(m.error)}</p>}
      <div className="actions">
        <button className="btn" disabled={m.isPending} onClick={confirm}>Konfirmasi</button>
        <button className="btn ghost" onClick={onClose}>Batal</button>
      </div>
    </div>
  );
}

export default function WorkOrdersPage() {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const focus = params.get("wo");
  const [pending, setPending] = useState<{ wo: WorkOrder; t: Transition } | null>(null);
  const lookups = useQuery({ queryKey: ["lookup"], queryFn: loadLookups, staleTime: 5 * 60_000 });
  const q = useInfiniteQuery({
    queryKey: ["work-orders"],
    queryFn: ({ pageParam }) => request<Page<WorkOrder>>(`/api/v1/work-orders/${pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ""}`),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => cursorOf(last.next),
  });
  const rows = q.data?.pages.flatMap((p) => p.results) ?? [];
  useEffect(() => { if (focus) document.querySelector(`[data-testid="wo-${focus}"]`)?.scrollIntoView?.({ block: "center" }); }, [focus, rows.length]);

  return (
    <section className="page">
      <div className="page-head"><h1>Work Order</h1><span className="muted">Penugasan teknisi belum tersedia di UI.</span></div>
      {q.isPending && <p className="muted">Memuat…</p>}
      {q.isError && <p role="alert">Gagal memuat Work Order: {errText(q.error)} <button className="btn ghost" onClick={() => void q.refetch()}>Coba lagi</button></p>}
      {q.isSuccess && rows.length === 0 && <p className="muted">Belum ada Work Order.</p>}
      {pending && <TransitionPanel key={`${pending.wo.id}-${pending.t.to}`} wo={pending.wo} t={pending.t} onClose={() => setPending(null)} />}
      {rows.length > 0 && (
        <div className="card">
          <table>
            <thead><tr><th>Status</th><th>Prioritas</th><th>Objek</th><th>Jadwal</th><th>Teknisi</th><th>Suku cadang (dipesan/butuh)</th><th>Catatan</th><th>Aksi</th></tr></thead>
            <tbody>
              {rows.map((w) => (
                <tr key={w.id} data-testid={`wo-${w.id}`} data-focus={focus === w.id}>
                  <td><span className={`badge ${STATUS_CLASS[w.status]}`}>{w.status}</span></td>
                  <td><span className={`badge ${PRIORITY_CLASS[w.priority]}`}>{w.priority}</span></td>
                  <td>{bearingLabel(w.bearing, lookups.data)}</td>
                  <td className="tabular">
                    {w.scheduled_start && w.scheduled_end ? <><Time iso={w.scheduled_start} /> – <Time iso={w.scheduled_end} /></> : "-"}
                    {w.status === "DRAFT" && <span className="note"> (saran)</span>}
                  </td>
                  <td className="mono" title="id pengguna; nama tidak tersedia untuk role ini">{w.assigned_technician ? w.assigned_technician.slice(0, 8) : "-"}</td>
                  <td>{w.parts.map((p) => `${p.spare_part_sku} ${p.quantity_reserved}/${p.quantity_required}`).join(", ") || "-"}</td>
                  <td className="wrap">{w.notes || "-"}</td>
                  <td className="actions">
                    {user && availableTransitions(w.status, user.role).map((t) => (
                      <button key={t.to} className={t.to === "CANCELLED" ? "btn ghost" : "btn"} onClick={() => setPending({ wo: w, t })}>{t.label}</button>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {q.hasNextPage && <p><button className="btn ghost" disabled={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>Muat lebih banyak</button></p>}
    </section>
  );
}
