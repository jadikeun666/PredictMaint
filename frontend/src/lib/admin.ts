import { BearingStatus, MachineCriticality, SensorAxis, SensorSensorType, SensorSource, UserRole } from "../generated/enums";

export type Values = Record<string, string | boolean>;
export interface Field {
  name: string; label: string; help?: string;
  kind: "text" | "email" | "password" | "int" | "decimal" | "date" | "checkbox" | "select";
  required?: boolean; // wajib saat membuat; saat mengubah, kolom wajib tidak boleh dikosongkan
  createOnly?: boolean; // tidak muncul dan tidak dikirim saat mengubah
  options?: readonly string[] | "machines" | "bearings";
  initial?: string | boolean;
}

// Nilai awal dicek terhadap daftar enum hasil generator, bukan diketik ulang.
const pick = <T extends string>(_all: readonly T[], x: NoInfer<T>) => x;

export const USER_FIELDS: Field[] = [
  { name: "username", label: "Username", kind: "text", required: true },
  { name: "email", label: "Email", kind: "email" },
  { name: "first_name", label: "Nama depan", kind: "text" },
  { name: "last_name", label: "Nama belakang", kind: "text" },
  { name: "role", label: "Peran", kind: "select", options: UserRole, required: true },
  { name: "is_active", label: "Aktif", kind: "checkbox", initial: true },
  { name: "password", label: "Password", kind: "password", required: true, help: "Wajib saat membuat pengguna; saat mengubah, kosongkan untuk tidak mengganti password." },
];
export const MACHINE_FIELDS: Field[] = [
  { name: "name", label: "Nama", kind: "text", required: true, help: "Menjadi bagian topic MQTT; tidak bisa diubah selama mesin punya sensor." },
  { name: "location", label: "Lokasi", kind: "text" },
  { name: "machine_type", label: "Tipe mesin", kind: "text", required: true },
  { name: "criticality", label: "Kritikalitas", kind: "select", options: MachineCriticality, required: true },
];
export const BEARING_FIELDS: Field[] = [
  { name: "machine", label: "Mesin", kind: "select", options: "machines", required: true, help: "Mesin dan label tidak bisa diubah selama bearing punya sensor." },
  { name: "position_label", label: "Label posisi", kind: "text", required: true, help: "Huruf, angka, titik, garis bawah, dan tanda hubung saja; menjadi bagian topic MQTT." },
  { name: "bearing_model", label: "Model bearing", kind: "text", required: true, help: "Dipakai mencocokkan suku cadang yang kompatibel." },
  { name: "ball_diameter_mm", label: "Diameter bola d (mm)", kind: "decimal", help: "Geometri wajib lengkap sebelum fitur frekuensi kerusakan (BPFO/BPFI/BSF/FTF) bisa dihitung." },
  { name: "pitch_diameter_mm", label: "Diameter pitch D (mm)", kind: "decimal" },
  { name: "contact_angle_deg", label: "Sudut kontak φ (derajat)", kind: "decimal" },
  { name: "num_balls", label: "Jumlah bola n", kind: "int" },
  { name: "installed_at", label: "Tanggal pasang", kind: "date" },
  { name: "status", label: "Status", kind: "select", options: BearingStatus, required: true, initial: pick(BearingStatus, "ACTIVE") },
];
export const SENSOR_FIELDS: Field[] = [
  { name: "bearing", label: "Bearing", kind: "select", options: "bearings", required: true, createOnly: true, help: "Satu sensor per bearing; tidak bisa dipindah setelah dibuat." },
  { name: "sensor_type", label: "Jenis sensor", kind: "select", options: SensorSensorType, required: true, initial: pick(SensorSensorType, "ACCELEROMETER") },
  { name: "axis", label: "Sumbu", kind: "select", options: SensorAxis, required: true, initial: pick(SensorAxis, "RADIAL") },
  { name: "sample_rate_hz", label: "Laju sampel (Hz)", kind: "int", required: true },
  { name: "source", label: "Sumber", kind: "select", options: SensorSource, required: true, initial: pick(SensorSource, "SIMULATED") },
];

export function initialValues(fields: Field[], row?: Record<string, unknown>): Values {
  return Object.fromEntries(fields.map((f) => [f.name,
    f.kind === "checkbox" ? (row ? Boolean(row[f.name]) : Boolean(f.initial))
    : f.kind === "password" ? ""
    : row ? String(row[f.name] ?? "") : String(f.initial ?? "")]));
}

function parseValue(f: Field, t: string): { error: string } | { value: unknown } {
  switch (f.kind) {
    case "int": return /^\d+$/.test(t) && Number.isSafeInteger(Number(t)) ? { value: Number(t) } : { error: `${f.label} harus bilangan bulat.` };
    case "decimal": return /^\d+(\.\d+)?$/.test(t) ? { value: t } : { error: `${f.label} harus berupa angka (pakai titik desimal).` };
    case "date": return /^\d{4}-\d{2}-\d{2}$/.test(t) ? { value: t } : { error: `${f.label} harus berformat TTTT-BB-HH.` };
    default: return { value: t };
  }
}

// Klien hanya menolak yang pasti salah; aturan lain (geometri, keunikan, kunci topic) diputuskan dan dijelaskan server per field.
export function buildBody(fields: Field[], values: Values, mode: "create" | "edit", initial?: Values): { error: string } | { body: Record<string, unknown> } {
  const body: Record<string, unknown> = {};
  for (const f of fields) {
    if (mode === "edit" && f.createOnly) continue;
    const v = values[f.name];
    if (f.kind === "checkbox") {
      if (mode === "create" || v !== initial?.[f.name]) body[f.name] = Boolean(v);
      continue;
    }
    const raw = String(v ?? "");
    const text = f.kind === "password" ? raw : raw.trim();
    if (mode === "edit") {
      if (f.kind === "password" && text === "") continue;
      if (text === String(initial?.[f.name] ?? "").trim()) continue;
    }
    if (text === "") {
      if (f.required) return { error: `${f.label} wajib diisi.` };
      if (mode === "edit") body[f.name] = f.kind === "int" || f.kind === "decimal" || f.kind === "date" ? null : "";
      continue;
    }
    const p = parseValue(f, text);
    if ("error" in p) return p;
    body[f.name] = p.value;
  }
  if (mode === "edit" && Object.keys(body).length === 0) return { error: "Tidak ada perubahan." };
  return { body };
}
