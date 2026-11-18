import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ApiError, cursorOf, request } from "../api/client";
import { loadLookups, type Lookups } from "../api/lookups";
import type { Alert, Page } from "../api/types";
import { useAuth } from "../auth/auth";
import { canResolveAlert } from "../auth/permissions";
import { SeverityBadge } from "../components/SeverityBadge";
import { fmtLocal, fmtUtc } from "../lib/format";
import { ALERT_TYPE_LABEL } from "../lib/labels";

const Time = ({ iso }: { iso: string }) => <time dateTime={iso} title={fmtUtc(iso)}>{fmtLocal(iso)}</time>;

function objectLabel(a: Alert, l?: Lookups): string {
  if (a.bearing) {
    const b = l?.bearings.get(a.bearing), m = b && l?.machines.get(b.machine);
    return b && m ? `${m.name} / ${b.position_label}` : `bearing ${a.bearing.slice(0, 8)}`;
  }
  const p = a.spare_part ? l?.parts.get(a.spare_part) : undefined;
  return p ? `${p.sku}` : "-";
}

export default function AlertsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [showResolved, setShowResolved] = useState(false);
  const lookups = useQuery({ queryKey: ["lookup"], queryFn: loadLookups, staleTime: 5 * 60_000 });
  const q = useInfiniteQuery({
    queryKey: ["alerts", showResolved],
    queryFn: ({ pageParam }) => {
      const p = new URLSearchParams();
      if (!showResolved) p.set("resolved", "false");
      if (pageParam) p.set("cursor", pageParam);
      const s = p.toString();
      return request<Page<Alert>>(`/api/v1/alerts/${s ? `?${s}` : ""}`);
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => cursorOf(last.next),
  });
  const resolve = useMutation({
    mutationFn: (id: string) => request(`/api/v1/alerts/${id}/resolve/`, { method: "POST" }),
    onSettled: () => qc.invalidateQueries({ queryKey: ["alerts"] }),
  });
  const rows = q.data?.pages.flatMap((p) => p.results) ?? [];
  const mayResolve = !!user && canResolveAlert(user.role);

  return (
    <section className="page">
      <div className="page-head">
        <h1>Alert</h1>
        <label className="muted">
          <input type="checkbox" checked={showResolved} onChange={(e) => setShowResolved(e.target.checked)} /> Tampilkan yang sudah selesai
        </label>
      </div>
      {q.isPending && <p className="muted">Memuat…</p>}
      {q.isError && (
        <p role="alert">
          Gagal memuat alert: {q.error instanceof ApiError ? q.error.detail : "tidak dapat menghubungi server"}{" "}
          <button className="btn ghost" onClick={() => void q.refetch()}>Coba lagi</button>
        </p>
      )}
      {resolve.error && <p role="alert">Gagal menyelesaikan alert: {resolve.error instanceof ApiError ? resolve.error.detail : "galat jaringan"}</p>}
      {q.isSuccess && rows.length === 0 && <p className="muted">{showResolved ? "Tidak ada alert." : "Tidak ada alert aktif."}</p>}
      {rows.length > 0 && (
        <div className="card">
          <table>
            <thead><tr><th>Severity</th><th>Jenis</th><th>Objek</th><th>Terpicu</th><th>Terakhir terlihat</th><th>Status</th><th /></tr></thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id}>
                  <td><SeverityBadge severity={a.severity} /></td>
                  <td>{ALERT_TYPE_LABEL[a.alert_type]}</td>
                  <td>{objectLabel(a, lookups.data)}</td>
                  <td className="tabular"><Time iso={a.triggered_at} /></td>
                  <td className="tabular"><Time iso={a.last_seen_at} /></td>
                  <td>{a.resolved_at ? <>Selesai <Time iso={a.resolved_at} /></> : "Aktif"}</td>
                  <td>
                    {mayResolve && !a.resolved_at && (
                      <button className="btn" disabled={resolve.isPending && resolve.variables === a.id} onClick={() => resolve.mutate(a.id)}>Selesaikan</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {q.hasNextPage && <p><button className="btn ghost" disabled={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>Muat lebih banyak</button></p>}
      {q.isSuccess && <p className="muted">Diperbarui <Time iso={new Date(q.dataUpdatedAt).toISOString()} /></p>}
    </section>
  );
}
