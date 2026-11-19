import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { Link } from "react-router";
import { ApiError, fetchAll, request } from "../api/client";
import { loadLookups } from "../api/lookups";
import type { Alert, Bearing, Page, Prediction } from "../api/types";
import { SeverityBadge } from "../components/SeverityBadge";
import { Time } from "../components/Time";
import { AlertSeverity, type PredictionPredictionType } from "../generated/enums";
import { isStale } from "../lib/format";

const REJECTED_HINT = "Prediksi fault berkeyakinan tinggi pada bearing_model yang belum divalidasi untuk model ini dipetakan ke UNKNOWN. Keyakinan yang tampil adalah nilai mentah model, bukan tanda bahwa kondisinya tidak diketahui. Jalur normal selalu memetakan keyakinan < 0,6 ke UNKNOWN.";

// Urutan API menurun menurut predicted_at, jadi baris pertama = terbaru (diverifikasi oleh smoke-dashboard).
const latest = (bearing: string, type: PredictionPredictionType) =>
  request<Page<Prediction>>(`/api/v1/predictions/?bearing=${bearing}&prediction_type=${type}`).then((p) => p.results[0] ?? null);

function Stamp({ p }: { p: Prediction }) {
  const stale = isStale(p.predicted_at);
  return (
    <span className="stamp" data-stale={stale}>
      {stale && <strong>Data lama · </strong>}<Time iso={p.predicted_at} /> · <span className="mono">{p.model_version}</span>
    </span>
  );
}

function Slot({ q, empty, children }: { q: UseQueryResult<Prediction | null>; empty: string; children: (p: Prediction) => React.ReactNode }) {
  if (q.isPending) return <span className="muted">Memuat…</span>;
  if (q.isError) return <span role="alert">Gagal memuat{q.error instanceof ApiError ? `: ${q.error.detail}` : ""}</span>;
  if (!q.data) return <span className="muted">{empty}</span>;
  return <>{children(q.data)}<br /><Stamp p={q.data} /></>;
}

function Classification({ p }: { p: Prediction }) {
  const conf = p.classification_confidence;
  // 0,6 = ambang UNKNOWN di ml-pipeline.md section 1 poin 5.
  const rejected = p.fault_class === "UNKNOWN" && conf !== null && parseFloat(conf) >= 0.6;
  return (
    <>
      <span className={`badge fault-${(p.fault_class ?? "").toLowerCase().replace("_", "-")}`}>{p.fault_class}</span>{" "}
      <span className="tabular">keyakinan {conf}</span>
      {rejected && <details className="note"><summary>ditolak penjaga provenance</summary>{REJECTED_HINT}</details>}
    </>
  );
}

function Rul({ p }: { p: Prediction }) {
  return (
    <>
      <span className="tabular">{p.predicted_rul_hours} jam</span>{" "}
      <span className="muted tabular">(pita {p.rul_confidence_band_low_hours}–{p.rul_confidence_band_high_hours} jam)</span>
      <br /><span className="note">Informasi saja: alert RUL dimatikan; pita = ± RMSE evaluasi, bukan interval formal.</span>
    </>
  );
}

function BearingCard({ b, machineName, alertsQ }: { b: Bearing; machineName: string; alertsQ: UseQueryResult<Alert[]> }) {
  const cls = useQuery({ queryKey: ["predictions", b.id, "CLASSIFICATION"], queryFn: () => latest(b.id, "CLASSIFICATION") });
  const rul = useQuery({ queryKey: ["predictions", b.id, "RUL"], queryFn: () => latest(b.id, "RUL") });
  const mine = alertsQ.data?.filter((a) => a.bearing === b.id) ?? [];
  const worst = mine.reduce<Alert | null>((w, a) => (!w || AlertSeverity.indexOf(a.severity) > AlertSeverity.indexOf(w.severity) ? a : w), null);
  return (
    <article className="card pad bearing-card">
      <h2>{machineName} / {b.position_label}</h2>
      <p className="muted mono">{b.bearing_model}</p>
      <dl className="facts">
        <dt>Klasifikasi</dt>
        <dd><Slot q={cls} empty="belum ada prediksi">{(p) => <Classification p={p} />}</Slot></dd>
        <dt>RUL</dt>
        <dd><Slot q={rul} empty="belum ada prediksi RUL">{(p) => <Rul p={p} />}</Slot></dd>
        <dt>Alert aktif</dt>
        <dd data-testid={`alerts-${b.id}`}>
          {alertsQ.isError ? "tidak dapat dimuat" : alertsQ.isPending ? "Memuat…" : <>{mine.length} {worst && <SeverityBadge severity={worst.severity} />} {mine.length > 0 && <Link to="/alerts">lihat</Link>}</>}
        </dd>
        <dt>RPM · status sensor</dt>
        <dd className="muted">tidak tersedia (belum ada endpoint)</dd>
      </dl>
    </article>
  );
}

export default function DashboardPage() {
  const lookups = useQuery({ queryKey: ["lookup"], queryFn: loadLookups, staleTime: 5 * 60_000 });
  // shortcut: semua alert aktif dimuat sekaligus; ganti dengan hitungan per bearing bila alert aktif melewati beberapa ratus.
  const alertsQ = useQuery({ queryKey: ["alerts", "active-all"], queryFn: () => fetchAll<Alert>("/api/v1/alerts/?resolved=false") });
  const all = lookups.data ? [...lookups.data.bearings.values()] : [];
  const active = all.filter((b) => b.status === "ACTIVE")
    .sort((a, b) => (lookups.data!.machines.get(a.machine)?.name ?? "").localeCompare(lookups.data!.machines.get(b.machine)?.name ?? "") || a.position_label.localeCompare(b.position_label));
  const hidden = all.length - active.length;
  return (
    <section className="page">
      <div className="page-head"><h1>Dashboard</h1><span className="muted">Prediksi terakhir yang tersimpan. 3D dan spectrogram belum tersedia.</span></div>
      {lookups.isPending && <p className="muted">Memuat…</p>}
      {lookups.isError && <p role="alert">Gagal memuat daftar bearing{lookups.error instanceof ApiError ? `: ${lookups.error.detail}` : ""} <button className="btn ghost" onClick={() => void lookups.refetch()}>Coba lagi</button></p>}
      {lookups.isSuccess && active.length === 0 && <p className="muted">Belum ada bearing terdaftar.</p>}
      <div className="grid">
        {active.map((b) => <BearingCard key={b.id} b={b} machineName={lookups.data?.machines.get(b.machine)?.name ?? "mesin"} alertsQ={alertsQ} />)}
      </div>
      {hidden > 0 && <p className="muted">{hidden} bearing RETIRED disembunyikan.</p>}
    </section>
  );
}
