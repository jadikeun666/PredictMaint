import { useQueries, useQuery, type UseQueryResult } from "@tanstack/react-query";
import { Link } from "react-router";
import { ApiError, fetchAll, request } from "../api/client";
import { loadLookups } from "../api/lookups";
import type { Alert, Bearing, Page, Prediction } from "../api/types";
import { SeverityBadge } from "../components/SeverityBadge";
import { Time } from "../components/Time";
import { AlertSeverity, type PredictionPredictionType } from "../generated/enums";
import { isStale, newestIso, relativeAge, STALE_AFTER_MS } from "../lib/format";
import { useNow } from "../lib/useNow";

const REJECTED_HINT = "Prediksi fault berkeyakinan tinggi pada bearing_model yang belum divalidasi untuk model ini dipetakan ke UNKNOWN. Keyakinan yang tampil adalah nilai mentah model, bukan tanda bahwa kondisinya tidak diketahui. Jalur normal selalu memetakan keyakinan < 0,6 ke UNKNOWN.";

// Urutan API menurun menurut predicted_at, jadi baris pertama = terbaru (diverifikasi oleh smoke-dashboard).
const latest = (bearing: string, type: PredictionPredictionType) =>
  request<Page<Prediction>>(`/api/v1/predictions/?bearing=${bearing}&prediction_type=${type}`).then((p) => p.results[0] ?? null);
// Kartu dan banner halaman memakai kunci yang sama, jadi react-query hanya meminta sekali.
const latestQuery = (bearing: string, type: PredictionPredictionType) => ({ queryKey: ["predictions", bearing, type] as const, queryFn: () => latest(bearing, type) });

export function Stamp({ p }: { p: Prediction }) {
  const now = useNow();
  const stale = isStale(p.predicted_at, now);
  return (
    <span className="stamp" data-stale={stale}>
      {stale && <strong>Data lama · </strong>}{relativeAge(p.predicted_at, now)} · <Time iso={p.predicted_at} /> · <span className="mono">{p.model_version}</span>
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
      <span className={`badge lg fault-${(p.fault_class ?? "").toLowerCase().replace("_", "-")}`}>{p.fault_class}</span>{" "}
      <span className="tabular">keyakinan {conf}</span>
      {rejected && <details className="note"><summary>ditolak penjaga provenance</summary>{REJECTED_HINT}</details>}
    </>
  );
}

function Rul({ p }: { p: Prediction }) {
  return (
    <>
      <span className="value tabular">{p.predicted_rul_hours} jam</span>{" "}
      <span className="muted tabular">(pita {p.rul_confidence_band_low_hours}–{p.rul_confidence_band_high_hours} jam)</span>{" "}
      <span className="tag">informasi saja</span>
    </>
  );
}

function BearingCard({ b, machineName, alertsQ }: { b: Bearing; machineName: string; alertsQ: UseQueryResult<Alert[]> }) {
  const cls = useQuery(latestQuery(b.id, "CLASSIFICATION"));
  const rul = useQuery(latestQuery(b.id, "RUL"));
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
        <dd className="muted">tidak tersedia</dd>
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
  const preds = useQueries({ queries: active.flatMap((b) => [latestQuery(b.id, "CLASSIFICATION"), latestQuery(b.id, "RUL")]) });
  const newest = preds.length > 0 && preds.every((q) => q.isSuccess) ? newestIso(preds.map((q) => q.data?.predicted_at)) : null;
  const now = useNow();
  const allStale = newest !== null && isStale(newest, now);
  return (
    <section className="page wide">
      <div className="page-head"><h1>Dashboard</h1><span className="muted">Prediksi terakhir yang tersimpan. 3D dan spectrogram belum tersedia.</span></div>
      {allStale && newest && (
        <p className="banner" role="note" data-testid="stale-banner">
          <strong>Semua prediksi berumur lebih dari {STALE_AFTER_MS / 3_600_000} jam.</strong> Terbaru: <Time iso={newest} /> ({relativeAge(newest, now)}). Pipeline atau simulator mungkin tidak berjalan; angka di bawah bukan kondisi saat ini.
        </p>
      )}
      {lookups.isPending && <p className="muted">Memuat…</p>}
      {lookups.isError && <p role="alert">Gagal memuat daftar bearing{lookups.error instanceof ApiError ? `: ${lookups.error.detail}` : ""} <button className="btn ghost" onClick={() => void lookups.refetch()}>Coba lagi</button></p>}
      {lookups.isSuccess && active.length === 0 && <p className="muted">Belum ada bearing terdaftar.</p>}
      <div className="grid">
        {active.map((b) => <BearingCard key={b.id} b={b} machineName={lookups.data?.machines.get(b.machine)?.name ?? "mesin"} alertsQ={alertsQ} />)}
      </div>
      {hidden > 0 && <p className="muted">{hidden} bearing RETIRED disembunyikan.</p>}
      <details className="howto">
        <summary>Cara membaca halaman ini</summary>
        <ul>
          <li>Angka adalah prediksi terakhir yang tersimpan, bukan kondisi saat ini. "Data lama" berarti lebih dari {STALE_AFTER_MS / 3_600_000} jam sejak prediksi dibuat.</li>
          <li>RUL hanya informasi: alert RUL dimatikan sampai ada model dan kebijakan yang tervalidasi. Pita adalah ± RMSE evaluasi model, bukan interval formal, dan bisa lebih lebar dari umur bearing.</li>
          {/* shortcut: pernyataan statis dari ml-pipeline.md; ganti dengan data registry model bila endpoint info model sudah ada. */}
          <li>Model RUL (lstm-rul) dilatih hanya pada data run-to-failure IMS; nilainya pada bearing lain (mis. rig CWRU) tidak divalidasi.</li>
          <li>RPM, status sensor, visual 3D, dan spectrogram belum tersedia.</li>
        </ul>
      </details>
    </section>
  );
}
