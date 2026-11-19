import type { Resource } from "../components/CrudSection";
import { Time } from "../components/Time";
import type { Bearing, Machine, Sensor, User } from "../api/types";
import { BEARING_FIELDS, MACHINE_FIELDS, SENSOR_FIELDS, USER_FIELDS } from "../lib/admin";
import { bearingLabel } from "../lib/objects";

export const USERS: Resource<User> = {
  key: "users", title: "Pengguna", singular: "pengguna", path: "/api/v1/users/", fields: USER_FIELDS,
  columns: [
    { header: "Username", cell: (r, c) => <>{r.username}{r.id === c.meId && <> <span className="badge">Anda</span></>}</> },
    { header: "Email", cell: (r) => r.email || "-" },
    { header: "Nama", cell: (r) => `${r.first_name} ${r.last_name}`.trim() || "-" },
    { header: "Peran", cell: (r) => r.role },
    { header: "Aktif", cell: (r) => (r.is_active ? "Ya" : "Tidak") },
    { header: "Terdaftar", cell: (r) => <Time iso={r.date_joined} /> },
  ],
  label: (r) => r.username,
  canDelete: (r, meId) => r.id !== meId, // backend menolak hapus akun sendiri (409); tombol disembunyikan agar tidak menjebak
};
export const MACHINES: Resource<Machine> = {
  key: "machines", title: "Mesin", singular: "mesin", path: "/api/v1/machines/", fields: MACHINE_FIELDS,
  columns: [
    { header: "Nama", cell: (r) => r.name }, { header: "Lokasi", cell: (r) => r.location || "-" }, { header: "Tipe", cell: (r) => r.machine_type || "-" },
    { header: "Kritikalitas", cell: (r) => r.criticality }, { header: "Dibuat", cell: (r) => <Time iso={r.created_at} /> },
  ],
  label: (r) => r.name,
};
export const BEARINGS: Resource<Bearing> = {
  key: "bearings", title: "Bearing", singular: "bearing", path: "/api/v1/bearings/", fields: BEARING_FIELDS,
  columns: [
    { header: "Mesin / label", cell: (r, c) => bearingLabel(r.id, c.l) },
    { header: "Model", cell: (r) => r.bearing_model },
    { header: "Geometri", cell: (r) => r.ball_diameter_mm !== null && r.pitch_diameter_mm !== null && r.contact_angle_deg !== null && r.num_balls !== null
      ? <span className="tabular">{`d ${r.ball_diameter_mm} · D ${r.pitch_diameter_mm} · φ ${r.contact_angle_deg}° · n ${r.num_balls}`}</span>
      : <span className="note">geometri belum lengkap (fitur frekuensi kerusakan belum bisa dihitung)</span> },
    { header: "Status", cell: (r) => r.status }, { header: "Dipasang", cell: (r) => r.installed_at ?? "-" },
  ],
  label: (r, l) => bearingLabel(r.id, l),
};
export const SENSORS: Resource<Sensor> = {
  key: "sensors", title: "Sensor", singular: "sensor", path: "/api/v1/sensors/", fields: SENSOR_FIELDS,
  columns: [
    { header: "Bearing", cell: (r, c) => bearingLabel(r.bearing, c.l) }, { header: "Jenis", cell: (r) => r.sensor_type }, { header: "Sumbu", cell: (r) => r.axis },
    { header: "Laju sampel (Hz)", cell: (r) => <span className="tabular">{r.sample_rate_hz}</span> }, { header: "Sumber", cell: (r) => r.source },
    { header: "Topic MQTT (dibuat server)", cell: (r) => <span className="mono">{r.mqtt_topic}</span> },
  ],
  label: (r, l) => `${bearingLabel(r.bearing, l)} / ${r.axis}`,
};
