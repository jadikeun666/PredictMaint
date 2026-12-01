import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";
import { cursorOf, fetchAll, request } from "../api/client";
import type { Alert, Page, SparePart, StockMovement } from "../api/types";
import { useAuth } from "../auth/auth";
import { canManageParts, canMoveStock } from "../auth/permissions";
import { Time } from "../components/Time";
import { errText } from "../lib/errors";
import { buildPartBody, EMPTY_PART_FORM, isLow, MOVEMENT_KINDS, validateMovement, type MovementKind, type PartForm } from "../lib/inventory";
import { Icon } from "../components/Icon";

type Panel = { kind: "move"; part: SparePart } | { kind: "part"; part: SparePart | null } | null;

function MovementPanel({ parts, preset, onClose }: { parts: SparePart[]; preset: SparePart; onClose: () => void }) {
  const qc = useQueryClient();
  const [partId, setPartId] = useState(preset.id);
  const [kind, setKind] = useState<MovementKind>("RECEIPT");
  const [qty, setQty] = useState("");
  const [reason, setReason] = useState("");
  const [localErr, setLocalErr] = useState<string | null>(null);
  const m = useMutation({
    mutationFn: (body: Record<string, unknown>) => request("/api/v1/stock-movements/", { method: "POST", body }),
    onSuccess: onClose,
    onSettled: () => { for (const k of ["spare-parts", "movements", "alerts"]) void qc.invalidateQueries({ queryKey: [k] }); },
  });
  function save() {
    setLocalErr(null);
    const v = validateMovement(kind, qty, reason);
    if ("error" in v) { setLocalErr(v.error); return; }
    m.mutate({ spare_part: partId, ...v.body });
  }
  return (
    <div className="card pad panel" role="region" aria-label="Catat pergerakan stok">
      <h2>Catat pergerakan stok</h2>
      <label>Suku cadang
        <select value={partId} onChange={(e) => setPartId(e.target.value)}>{parts.map((p) => <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>)}</select>
      </label>
      <label>Jenis
        <select value={kind} onChange={(e) => setKind(e.target.value as MovementKind)}>{MOVEMENT_KINDS.map((k) => <option key={k} value={k}>{k}</option>)}</select>
      </label>
      <p className="note">{kind === "RECEIPT"
        ? "Penerimaan barang (menambah stok). Penerimaan yang membawa stok ke titik pesan ulang atau lebih menyelesaikan alert LOW_STOCK otomatis."
        : "Koreksi manual, boleh positif atau negatif. Tidak menyelesaikan alert LOW_STOCK secara otomatis."}</p>
      <label>Jumlah<input inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} /></label>
      <label>{kind === "ADJUSTMENT" ? "Alasan penyesuaian" : "Catatan penerimaan (opsional)"}<input value={reason} onChange={(e) => setReason(e.target.value)} /></label>
      {localErr && <p role="alert">{localErr}</p>}
      {m.isError && <p role="alert">Gagal: {errText(m.error)}</p>}
      <div className="actions">
        <button className="btn" disabled={m.isPending} onClick={save}>Simpan</button>
        <button className="btn ghost" onClick={onClose}>Batal</button>
      </div>
    </div>
  );
}

function PartPanel({ part, onClose }: { part: SparePart | null; onClose: () => void }) {
  const qc = useQueryClient();
  const mode = part ? "edit" : "create";
  const [f, setF] = useState<PartForm>(part
    ? { sku: part.sku, name: part.name, quantity_on_hand: String(part.quantity_on_hand), reorder_point: String(part.reorder_point), reorder_quantity: String(part.reorder_quantity), unit_cost: part.unit_cost ?? "", supplier: part.supplier ?? "" }
    : EMPTY_PART_FORM);
  const [localErr, setLocalErr] = useState<string | null>(null);
  const m = useMutation({
    mutationFn: (body: Record<string, unknown>) => part
      ? request(`/api/v1/spare-parts/${part.id}/`, { method: "PATCH", body })
      : request("/api/v1/spare-parts/", { method: "POST", body }),
    onSuccess: onClose,
    onSettled: () => { for (const k of ["spare-parts", "lookup"]) void qc.invalidateQueries({ queryKey: [k] }); },
  });
  const set = (k: keyof PartForm) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  function save() {
    setLocalErr(null);
    const v = buildPartBody(f, mode);
    if ("error" in v) { setLocalErr(v.error); return; }
    m.mutate(v.body);
  }
  return (
    <div className="card pad panel" role="region" aria-label="Form suku cadang">
      <h2>{part ? "Ubah suku cadang" : "Tambah suku cadang"}</h2>
      <label>SKU<input value={f.sku} onChange={set("sku")} /></label>
      <label>Nama<input value={f.name} onChange={set("name")} /></label>
      {part
        ? <p className="note">Stok saat ini {part.quantity_on_hand}; stok hanya berubah lewat pergerakan stok.</p>
        : <label>Stok awal<input inputMode="numeric" value={f.quantity_on_hand} onChange={set("quantity_on_hand")} /></label>}
      <label>Titik pesan ulang<input inputMode="numeric" value={f.reorder_point} onChange={set("reorder_point")} /></label>
      <label>Jumlah pesan ulang<input inputMode="numeric" value={f.reorder_quantity} onChange={set("reorder_quantity")} /></label>
      <label>Harga satuan (opsional)<input inputMode="decimal" value={f.unit_cost} onChange={set("unit_cost")} /></label>
      <label>Pemasok (opsional)<input value={f.supplier} onChange={set("supplier")} /></label>
      {localErr && <p role="alert">{localErr}</p>}
      {m.isError && <p role="alert">Gagal: {errText(m.error)}</p>}
      <div className="actions">
        <button className="btn" disabled={m.isPending} onClick={save}>Simpan</button>
        <button className="btn ghost" onClick={onClose}>Batal</button>
      </div>
    </div>
  );
}

export default function InventoryPage() {
  const { user } = useAuth();
  const [panel, setPanel] = useState<Panel>(null);
  // shortcut: semua suku cadang dan alert LOW_STOCK aktif dimuat sekaligus; ganti dengan paginasi bila katalog melewati beberapa ratus part.
  const parts = useQuery({ queryKey: ["spare-parts"], queryFn: () => fetchAll<SparePart>("/api/v1/spare-parts/") });
  const lowAlerts = useQuery({ queryKey: ["alerts", "low-stock"], queryFn: () => fetchAll<Alert>("/api/v1/alerts/?alert_type=LOW_STOCK&resolved=false") });
  const mv = useInfiniteQuery({
    queryKey: ["movements"],
    queryFn: ({ pageParam }) => request<Page<StockMovement>>(`/api/v1/stock-movements/${pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ""}`),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => cursorOf(last.next),
  });
  const mayMove = !!user && canMoveStock(user.role), mayManage = !!user && canManageParts(user.role);
  const alerted = new Set(lowAlerts.data?.map((a) => a.spare_part) ?? []);
  const movements = mv.data?.pages.flatMap((p) => p.results) ?? [];
  const close = () => setPanel(null);

  return (
    <section className="page">
      <div className="page-head">
        <h1>Inventory</h1>
        {mayManage && <button className="btn" onClick={() => setPanel({ kind: "part", part: null })}>Tambah suku cadang</button>}
      </div>
      {panel?.kind === "move" && parts.data && <MovementPanel key={panel.part.id} parts={parts.data} preset={panel.part} onClose={close} />}
      {panel?.kind === "part" && <PartPanel key={panel.part?.id ?? "baru"} part={panel.part} onClose={close} />}

      {parts.isPending && <p className="muted">Memuat…</p>}
      {parts.isError && <p role="alert">Gagal memuat suku cadang: {errText(parts.error)} <button className="btn ghost" onClick={() => void parts.refetch()}>Coba lagi</button></p>}
      {parts.isSuccess && parts.data.length === 0 && <p className="muted">Belum ada suku cadang terdaftar.</p>}
      {parts.isSuccess && parts.data.length > 0 && (
        <div className="card">
          <table>
            <thead><tr><th>SKU</th><th>Nama</th><th>Stok</th><th>Titik pesan ulang</th><th>Status</th><th>Harga satuan</th><th>Pemasok</th><th /></tr></thead>
            <tbody>
              {parts.data.map((p) => {
                const low = isLow(p.quantity_on_hand, p.reorder_point), hasAlert = alerted.has(p.id);
                return (
                  <tr key={p.id} data-testid={`part-${p.id}`}>
                    <td className="mono">{p.sku}</td><td>{p.name}</td>
                    <td className="tabular">{p.quantity_on_hand}</td><td className="tabular">{p.reorder_point}</td>
                    <td className="wrap">
                      {low ? <span className="badge flag-low"><Icon name="down" /> Di bawah titik pesan ulang</span> : "Cukup"}
                      {hasAlert && <><br /><span className="note">Alert LOW_STOCK aktif</span></>}
                      {hasAlert && !low && <><br /><span className="note">Stok sudah cukup, tetapi alert hanya selesai otomatis lewat penerimaan (RECEIPT); penyesuaian tidak menyelesaikannya.</span></>}
                      {low && <><br /><span>Saran: pesan {p.reorder_quantity} unit dari {p.supplier ?? "pemasok belum diisi"}</span><br /><span className="note">Pemesanan dilakukan manual di luar sistem.</span></>}
                    </td>
                    <td className="tabular">{p.unit_cost ?? "-"}</td><td>{p.supplier ?? "-"}</td>
                    <td className="actions">
                      {mayMove && <button className="btn" onClick={() => setPanel({ kind: "move", part: p })}>Catat stok</button>}
                      {mayManage && <button className="btn ghost" onClick={() => setPanel({ kind: "part", part: p })}>Ubah</button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <h2 className="section">Riwayat pergerakan stok</h2>
      {mv.isPending && <p className="muted">Memuat…</p>}
      {mv.isError && <p role="alert">Gagal memuat riwayat: {errText(mv.error)} <button className="btn ghost" onClick={() => void mv.refetch()}>Coba lagi</button></p>}
      {mv.isSuccess && movements.length === 0 && <p className="muted">Belum ada pergerakan stok.</p>}
      {movements.length > 0 && (
        <div className="card">
          <table>
            <thead><tr><th>Waktu</th><th>SKU</th><th>Jenis</th><th>Jumlah</th><th>Alasan / catatan</th><th /></tr></thead>
            <tbody>
              {movements.map((m) => (
                <tr key={m.id} data-testid={`mv-${m.id}`}>
                  <td className="tabular"><Time iso={m.timestamp} /></td><td className="mono">{m.spare_part_sku}</td><td>{m.movement_type}</td>
                  <td className="tabular">{m.quantity > 0 ? `+${m.quantity}` : String(m.quantity)}</td>
                  <td className="wrap">{m.reason ?? "-"}</td>
                  <td>{m.reference_work_order && <Link to={`/work-orders?wo=${m.reference_work_order}`}>Work Order terkait</Link>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {mv.hasNextPage && <p><button className="btn ghost" disabled={mv.isFetchingNextPage} onClick={() => void mv.fetchNextPage()}>Muat lebih banyak</button></p>}
    </section>
  );
}
