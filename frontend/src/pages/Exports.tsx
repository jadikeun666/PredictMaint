import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { cursorOf, request, requestBlob } from "../api/client";
import { loadLookups, type Lookups } from "../api/lookups";
import type { ExportJob, Page } from "../api/types";
import { useAuth } from "../auth/auth";
import { canRequestExport } from "../auth/permissions";
import { Time } from "../components/Time";
import { ExportJobExportType } from "../generated/enums";
import { saveBlob } from "../lib/download";
import { errText } from "../lib/errors";
import { buildExportBody, needsPolling, POLL_MS, type ExportForm } from "../lib/exports";
import { toDateInput } from "../lib/gantt";
import { EXPORT_STATUS_CLASS, EXPORT_TYPE_LABEL } from "../lib/labels";
import { bearingLabel } from "../lib/objects";

const toggle = (xs: string[], v: string) => (xs.includes(v) ? xs.filter((x) => x !== v) : [...xs, v]);

function RequestForm({ lookups }: { lookups?: Lookups }) {
  const qc = useQueryClient();
  const day = 86_400_000;
  const [f, setF] = useState<ExportForm>(() => ({ type: "DIAGNOSTIC_PDF", start: toDateInput(Date.now() - 30 * day), end: toDateInput(Date.now()), bearing: "", machines: [], bearings: [] }));
  const [localErr, setLocalErr] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const m = useMutation({
    mutationFn: (body: unknown) => request("/api/v1/export-jobs/", { method: "POST", body }),
    onSuccess: () => setNotice("Permintaan diterima. Job diproses di antrean terpisah; status diperbarui otomatis."),
    onSettled: () => void qc.invalidateQueries({ queryKey: ["export-jobs"] }),
  });
  const bearingOpts = lookups ? [...lookups.bearings.keys()].map((id) => ({ id, label: bearingLabel(id, lookups) })).sort((a, b) => a.label.localeCompare(b.label)) : [];
  const machineOpts = lookups ? [...lookups.machines.values()] : [];
  const set = (patch: Partial<ExportForm>) => { setF({ ...f, ...patch }); setNotice(null); setLocalErr(null); };
  function submit() {
    setNotice(null); setLocalErr(null);
    const v = buildExportBody(f);
    if ("error" in v) { setLocalErr(v.error); return; }
    m.mutate(v.body);
  }
  return (
    <div className="card pad panel" role="region" aria-label="Minta ekspor">
      <h2>Minta ekspor</h2>
      <label>Jenis
        <select value={f.type} onChange={(e) => set({ type: e.target.value as ExportForm["type"] })}>
          {ExportJobExportType.map((t) => <option key={t} value={t}>{EXPORT_TYPE_LABEL[t]}</option>)}
        </select>
      </label>
      <div className="toolbar">
        <label>Dari<input type="date" value={f.start} onChange={(e) => set({ start: e.target.value })} /></label>
        <label>Sampai<input type="date" value={f.end} onChange={(e) => set({ end: e.target.value })} /></label>
      </div>
      {f.type === "DIAGNOSTIC_PDF" && (
        <label>Bearing
          <select value={f.bearing} onChange={(e) => set({ bearing: e.target.value })}>
            <option value="">{lookups ? "Pilih bearing…" : "Memuat…"}</option>
            {bearingOpts.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
          </select>
        </label>
      )}
      {f.type === "HISTORY_EXCEL" && (
        <>
          <fieldset className="filters"><legend>Mesin (kosong = semua)</legend>
            {machineOpts.map((x) => <label key={x.id} className="inline"><input type="checkbox" checked={f.machines.includes(x.id)} onChange={() => set({ machines: toggle(f.machines, x.id) })} />{x.name}</label>)}
          </fieldset>
          <fieldset className="filters"><legend>Bearing (kosong = semua)</legend>
            {bearingOpts.map((b) => <label key={b.id} className="inline"><input type="checkbox" checked={f.bearings.includes(b.id)} onChange={() => set({ bearings: toggle(f.bearings, b.id) })} />{b.label}</label>)}
          </fieldset>
          <p className="note">Dengan filter, hanya baris yang terkait bearing di cakupan itu yang ikut; alert tanpa bearing (mis. LOW_STOCK) hanya ikut bila tidak ada filter.</p>
        </>
      )}
      <p className="note">Rentang tanggal inklusif; seluruh hari terakhir ikut. Berkas ekspor tidak dihapus otomatis.</p>
      {localErr && <p role="alert">{localErr}</p>}
      {m.isError && <p role="alert">Gagal: {errText(m.error)}</p>}
      {notice && <p role="status">{notice}</p>}
      <div className="actions"><button className="btn" disabled={m.isPending} onClick={submit}>Buat ekspor</button></div>
    </div>
  );
}

function describeParams(j: ExportJob, l?: Lookups): string {
  if (j.params.bearing_id) return bearingLabel(j.params.bearing_id, l);
  const nm = j.params.machine_ids?.length ?? 0, nb = j.params.bearing_ids?.length ?? 0;
  return nm + nb === 0 ? "Semua mesin dan bearing" : `Filter: ${nm} mesin, ${nb} bearing`;
}

export default function ExportsPage() {
  const { user } = useAuth();
  const [dlErr, setDlErr] = useState<string | null>(null);
  const [dlBusy, setDlBusy] = useState<string | null>(null);
  const lookups = useQuery({ queryKey: ["lookup"], queryFn: loadLookups, staleTime: 5 * 60_000 });
  const q = useInfiniteQuery({
    queryKey: ["export-jobs"],
    queryFn: ({ pageParam }) => request<Page<ExportJob>>(`/api/v1/export-jobs/${pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ""}`),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => cursorOf(last.next),
    refetchInterval: (query) => (needsPolling(query.state.data?.pages.flatMap((p) => p.results.map((j) => j.status)) ?? []) ? POLL_MS : false),
  });
  const rows = q.data?.pages.flatMap((p) => p.results) ?? [];

  // shortcut: berkas diunduh penuh ke memori sebagai blob; ganti dengan URL bertanda tangan bila ekspor melewati puluhan MB.
  async function download(j: ExportJob) {
    setDlErr(null); setDlBusy(j.id);
    try {
      const { blob, filename } = await requestBlob(j.download_url ?? `/api/v1/export-jobs/${j.id}/download/`);
      saveBlob(blob, filename ?? `${j.export_type.toLowerCase()}-${j.id}`);
    } catch (e) { setDlErr(errText(e)); } finally { setDlBusy(null); }
  }

  return (
    <section className="page">
      <div className="page-head"><h1>Ekspor</h1><span className="muted">Laporan diagnostik (PDF) dan riwayat (Excel).</span></div>
      {user && canRequestExport(user.role)
        ? <RequestForm lookups={lookups.data} />
        : <p className="muted">Hanya ENGINEER dan ADMIN dapat meminta ekspor.</p>}
      {dlErr && <p role="alert">Gagal mengunduh: {dlErr}</p>}
      {q.isPending && <p className="muted">Memuat…</p>}
      {q.isError && <p role="alert">Gagal memuat daftar ekspor: {errText(q.error)} <button className="btn ghost" onClick={() => void q.refetch()}>Coba lagi</button></p>}
      {q.isSuccess && rows.length === 0 && <p className="muted">Belum ada ekspor.</p>}
      {rows.length > 0 && (
        <div className="card">
          <table>
            <thead><tr><th>Jenis</th><th>Status</th><th>Cakupan</th><th>Rentang (awal inklusif – akhir eksklusif)</th><th>Diminta</th><th>Oleh</th><th>Selesai</th><th /></tr></thead>
            <tbody>
              {rows.map((j) => (
                <tr key={j.id} data-testid={`job-${j.id}`}>
                  <td>{EXPORT_TYPE_LABEL[j.export_type]}</td>
                  <td><span className={`badge ${EXPORT_STATUS_CLASS[j.status]}`}>{j.status}</span></td>
                  <td>{describeParams(j, lookups.data)}</td>
                  <td className="tabular"><Time iso={j.params.start} /> – <Time iso={j.params.end} /></td>
                  <td className="tabular"><Time iso={j.requested_at} /></td>
                  <td className="mono" title={j.requested_by}>{j.requested_by === user?.id ? "Anda" : j.requested_by.slice(0, 8)}</td>
                  <td className="tabular">{j.completed_at ? <Time iso={j.completed_at} /> : "-"}</td>
                  <td className="actions">
                    {j.status === "COMPLETED" && <button className="btn" disabled={dlBusy === j.id} onClick={() => void download(j)}>Unduh</button>}
                    {(j.status === "PENDING" || j.status === "RUNNING") && <span className="muted">Memproses…</span>}
                    {j.status === "FAILED" && <span className="note">Gagal; ajukan permintaan baru.</span>}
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
