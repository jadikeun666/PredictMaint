import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { ApiError, fetchAll, request } from "../api/client";
import type { Lookups } from "../api/lookups";
import { buildBody, initialValues, type Field, type Values } from "../lib/admin";
import { errText } from "../lib/errors";
import { bearingLabel } from "../lib/objects";

export interface Resource<R extends { id: string }> {
  key: string; title: string; singular: string; path: string; fields: Field[];
  columns: { header: string; cell: (r: R, c: { l?: Lookups; meId: string }) => ReactNode }[];
  label: (r: R, l?: Lookups) => string;
  canDelete?: (r: R, meId: string) => boolean;
}
type Panel<R> = { mode: "create" } | { mode: "edit"; row: R } | { mode: "delete"; row: R } | null;
type Opt = { value: string; label: string };

const byLabel = (a: Opt, b: Opt) => a.label.localeCompare(b.label);
function optionsFor(f: Field, l?: Lookups): Opt[] {
  if (f.options === "machines") return l ? [...l.machines.values()].map((m) => ({ value: m.id, label: m.name })).sort(byLabel) : [];
  if (f.options === "bearings") return l ? [...l.bearings.keys()].map((id) => ({ value: id, label: bearingLabel(id, l) })).sort(byLabel) : [];
  return (f.options ?? []).map((v) => ({ value: v, label: v }));
}
const show = (v: unknown) => (Array.isArray(v) ? v.join(", ") : typeof v === "string" ? v : JSON.stringify(v));
const fieldErr = (e: unknown, name: string): string | null => (e instanceof ApiError && e.errors?.[name] !== undefined ? show(e.errors[name]) : null);
function generalErr(e: unknown, fields: Field[]): string | null {
  if (!e) return null;
  if (!(e instanceof ApiError)) return errText(e);
  const rest = Object.entries(e.errors ?? {}).filter(([k]) => !fields.some((f) => f.name === k)).map(([k, v]) => `${k}: ${show(v)}`).join("; ");
  return rest ? `${e.detail} (${rest})` : e.detail;
}

function RecordForm<R extends { id: string }>({ res, row, lookups, onClose, onSaved }: { res: Resource<R>; row?: R; lookups?: Lookups; onClose: () => void; onSaved: () => void }) {
  const mode = row ? "edit" : "create";
  const [initial] = useState(() => initialValues(res.fields, row as unknown as Record<string, unknown> | undefined));
  const [values, setValues] = useState<Values>(initial);
  const [localErr, setLocalErr] = useState<string | null>(null);
  const m = useMutation({
    mutationFn: (body: Record<string, unknown>) => (row ? request(`${res.path}${row.id}/`, { method: "PATCH", body }) : request(res.path, { method: "POST", body })),
    onSuccess: () => { onSaved(); onClose(); },
  });
  function save() {
    setLocalErr(null);
    const v = buildBody(res.fields, values, mode, initial);
    if ("error" in v) { setLocalErr(v.error); return; }
    m.mutate(v.body);
  }
  const general = generalErr(m.error, res.fields);
  const heading = `${row ? "Ubah" : "Tambah"} ${res.singular}`;
  return (
    <div className="card pad panel" role="region" aria-label={heading}>
      <h2>{heading}</h2>
      {res.fields.filter((f) => !(mode === "edit" && f.createOnly)).map((f, i) => {
        const id = `${res.key}-${f.name}`, err = fieldErr(m.error, f.name), v = values[f.name];
        const set = (x: string | boolean) => setValues({ ...values, [f.name]: x });
        if (f.kind === "checkbox") return <label key={f.name} className="inline"><input type="checkbox" checked={Boolean(v)} onChange={(e) => set(e.target.checked)} />{f.label}</label>;
        const aria = { "aria-invalid": err ? true : undefined, "aria-describedby": [f.help ? `${id}-h` : "", err ? `${id}-e` : ""].filter(Boolean).join(" ") || undefined };
        return (
          <div key={f.name} className="field">
            <label htmlFor={id}>{f.label}</label>
            {f.kind === "select" ? (
              <select id={id} value={String(v)} onChange={(e) => set(e.target.value)} autoFocus={i === 0} {...aria}>
                <option value="">Pilih…</option>
                {optionsFor(f, lookups).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            ) : (
              <input id={id} value={String(v)} onChange={(e) => set(e.target.value)} autoFocus={i === 0}
                type={f.kind === "password" ? "password" : f.kind === "email" ? "email" : f.kind === "date" ? "date" : "text"}
                inputMode={f.kind === "int" ? "numeric" : f.kind === "decimal" ? "decimal" : undefined}
                autoComplete={f.kind === "password" ? "new-password" : "off"} {...aria} />
            )}
            {f.help && <small id={`${id}-h`}>{f.help}</small>}
            {err && <span id={`${id}-e`} className="field-error" role="alert">{err}</span>}
          </div>
        );
      })}
      {localErr && <p role="alert">{localErr}</p>}
      {general && <p role="alert">Gagal: {general}</p>}
      <div className="actions">
        <button className="btn" disabled={m.isPending} onClick={save}>Simpan</button>
        <button className="btn ghost" onClick={onClose}>Batal</button>
      </div>
    </div>
  );
}

function DeleteConfirm<R extends { id: string }>({ res, row, lookups, onClose, onDeleted }: { res: Resource<R>; row: R; lookups?: Lookups; onClose: () => void; onDeleted: () => void }) {
  const m = useMutation({
    mutationFn: () => request(`${res.path}${row.id}/`, { method: "DELETE" }),
    onSuccess: () => { onDeleted(); onClose(); },
  });
  return (
    <div className="card pad panel" role="region" aria-label="Konfirmasi hapus">
      <h2>Hapus {res.singular}?</h2>
      <p><strong>{res.label(row, lookups)}</strong> akan dihapus permanen dan tidak bisa dikembalikan. Penghapusan ditolak bila masih dirujuk data lain.</p>
      {m.isError && <p role="alert">Gagal menghapus: {errText(m.error)}</p>}
      <div className="actions">
        <button className="btn danger" disabled={m.isPending} onClick={() => m.mutate()}>Ya, hapus</button>
        <button className="btn ghost" onClick={onClose}>Batal</button>
      </div>
    </div>
  );
}

export function CrudSection<R extends { id: string }>({ res, lookups, meId }: { res: Resource<R>; lookups?: Lookups; meId: string }) {
  const qc = useQueryClient();
  const [panel, setPanel] = useState<Panel<R>>(null);
  // shortcut: semua baris dimuat sekaligus; ganti dengan paginasi bila data melewati beberapa ratus baris.
  const list = useQuery({ queryKey: ["admin", res.key], queryFn: () => fetchAll<R>(res.path) });
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["admin"] }); void qc.invalidateQueries({ queryKey: ["lookup"] }); };
  const close = () => setPanel(null);
  return (
    <>
      <div className="page-head">
        <h2 className="section">{res.title}</h2>
        <button className="btn" onClick={() => setPanel({ mode: "create" })}>Tambah {res.singular}</button>
      </div>
      {panel?.mode === "create" && <RecordForm key="baru" res={res} lookups={lookups} onClose={close} onSaved={refresh} />}
      {panel?.mode === "edit" && <RecordForm key={`ubah-${panel.row.id}`} res={res} row={panel.row} lookups={lookups} onClose={close} onSaved={refresh} />}
      {panel?.mode === "delete" && <DeleteConfirm key={`hapus-${panel.row.id}`} res={res} row={panel.row} lookups={lookups} onClose={close} onDeleted={refresh} />}
      {list.isPending && <p className="muted">Memuat…</p>}
      {list.isError && <p role="alert">Gagal memuat {res.title.toLowerCase()}: {errText(list.error)} <button className="btn ghost" onClick={() => void list.refetch()}>Coba lagi</button></p>}
      {list.isSuccess && list.data.length === 0 && <p className="muted">Belum ada data.</p>}
      {list.isSuccess && list.data.length > 0 && (
        <div className="card">
          <table>
            <thead><tr>{res.columns.map((c) => <th key={c.header}>{c.header}</th>)}<th>Aksi</th></tr></thead>
            <tbody>
              {list.data.map((r) => (
                <tr key={r.id} data-testid={`row-${r.id}`}>
                  {res.columns.map((c) => <td key={c.header}>{c.cell(r, { l: lookups, meId })}</td>)}
                  <td className="actions">
                    <button className="btn ghost" aria-label={`Ubah ${res.label(r, lookups)}`} onClick={() => setPanel({ mode: "edit", row: r })}>Ubah</button>
                    {(res.canDelete?.(r, meId) ?? true) && <button className="btn ghost" aria-label={`Hapus ${res.label(r, lookups)}`} onClick={() => setPanel({ mode: "delete", row: r })}>Hapus</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
