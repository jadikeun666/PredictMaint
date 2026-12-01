import { describe, expect, it } from "vitest";
import { BEARING_FIELDS, buildBody, initialValues, MACHINE_FIELDS, SENSOR_FIELDS, USER_FIELDS, type Values } from "../src/lib/admin";

const blank = (fields: Parameters<typeof initialValues>[0], over: Values = {}): Values => ({ ...initialValues(fields), ...over });

describe("buildBody: membuat", () => {
  it("user: kolom wajib diperiksa berurutan sesuai urutan form", () => {
    expect(buildBody(USER_FIELDS, blank(USER_FIELDS), "create")).toEqual({ error: "Username wajib diisi." });
    expect(buildBody(USER_FIELDS, blank(USER_FIELDS, { username: "budi" }), "create")).toEqual({ error: "Peran wajib diisi." });
    expect(buildBody(USER_FIELDS, blank(USER_FIELDS, { username: "budi", role: "VIEWER" }), "create")).toEqual({ error: "Password wajib diisi." });
  });
  it("user valid: opsional kosong dihilangkan, teks dipangkas, password tidak dipangkas, checkbox selalu ikut", () => {
    expect(buildBody(USER_FIELDS, blank(USER_FIELDS, { username: " budi ", role: "VIEWER", password: " rahasia 123 " }), "create"))
      .toEqual({ body: { username: "budi", role: "VIEWER", is_active: true, password: " rahasia 123 " } });
  });
  const bearing = { machine: "m1", position_label: "drive-end", bearing_model: "SKF 6205" };
  it("bearing: desimal tetap string persis, bilangan bulat menjadi angka, tanggal kosong dihilangkan, status bawaan ACTIVE", () => {
    const v = blank(BEARING_FIELDS, { ...bearing, ball_diameter_mm: "7.94", pitch_diameter_mm: "39.04", contact_angle_deg: "0", num_balls: "9" });
    expect(buildBody(BEARING_FIELDS, v, "create")).toEqual({ body: { ...bearing, ball_diameter_mm: "7.94", pitch_diameter_mm: "39.04", contact_angle_deg: "0", num_balls: 9, status: "ACTIVE" } });
  });
  it("bearing: geometri boleh kosong saat dibuat (server yang memutuskan kelayakan)", () => {
    expect(buildBody(BEARING_FIELDS, blank(BEARING_FIELDS, bearing), "create")).toEqual({ body: { ...bearing, status: "ACTIVE" } });
  });
  it.each([
    [{ num_balls: "9.5" }, "Jumlah bola n harus bilangan bulat."],
    [{ ball_diameter_mm: "7,94" }, "Diameter bola d (mm) harus berupa angka (pakai titik desimal)."],
    [{ pitch_diameter_mm: "-3" }, "Diameter pitch D (mm) harus berupa angka (pakai titik desimal)."],
    [{ installed_at: "01/02/2026" }, "Tanggal pasang harus berformat TTTT-BB-HH."],
  ] as [Values, string][])("bearing: %j ditolak", (over, msg) => {
    expect(buildBody(BEARING_FIELDS, blank(BEARING_FIELDS, { ...bearing, ...over }), "create")).toEqual({ error: msg });
  });
  it("sensor: bearing wajib; laju sampel menjadi angka", () => {
    expect(buildBody(SENSOR_FIELDS, blank(SENSOR_FIELDS, { sample_rate_hz: "48000" }), "create")).toEqual({ error: "Bearing wajib diisi." });
    expect(buildBody(SENSOR_FIELDS, blank(SENSOR_FIELDS, { bearing: "b1", sample_rate_hz: "48000" }), "create"))
      .toEqual({ body: { bearing: "b1", sensor_type: "ACCELEROMETER", axis: "RADIAL", sample_rate_hz: 48000, source: "SIMULATED" } });
  });
});

describe("buildBody: mesin (machine_type wajib di backend, terbukti lewat penolakan nyata)", () => {
  it("tanpa tipe mesin ditolak di klien; dengan tipe, kolom opsional kosong dihilangkan", () => {
    expect(buildBody(MACHINE_FIELDS, blank(MACHINE_FIELDS, { name: "X", criticality: "MEDIUM" }), "create")).toEqual({ error: "Tipe mesin wajib diisi." });
    expect(buildBody(MACHINE_FIELDS, blank(MACHINE_FIELDS, { name: "X", machine_type: "rig", criticality: "MEDIUM" }), "create"))
      .toEqual({ body: { name: "X", machine_type: "rig", criticality: "MEDIUM" } });
  });
});

describe("buildBody: mengubah", () => {
  const machine = { id: "m1", name: "IMS Set 1", location: "Lab", machine_type: "rig", criticality: "MEDIUM", created_at: "x" };
  const init = initialValues(MACHINE_FIELDS, machine);
  it("hanya field yang berubah; tanpa perubahan (termasuk beda spasi saja) ditolak", () => {
    expect(buildBody(MACHINE_FIELDS, { ...init, location: "Lab 2" }, "edit", init)).toEqual({ body: { location: "Lab 2" } });
    expect(buildBody(MACHINE_FIELDS, init, "edit", init)).toEqual({ error: "Tidak ada perubahan." });
    expect(buildBody(MACHINE_FIELDS, { ...init, name: "  IMS Set 1 " }, "edit", init)).toEqual({ error: "Tidak ada perubahan." });
  });
  it("mengosongkan kolom wajib ditolak; kolom opsional teks menjadi string kosong", () => {
    expect(buildBody(MACHINE_FIELDS, { ...init, name: "" }, "edit", init)).toEqual({ error: "Nama wajib diisi." });
    expect(buildBody(MACHINE_FIELDS, { ...init, location: "" }, "edit", init)).toEqual({ body: { location: "" } });
  });
  it("user: password kosong dilewati, terisi ikut; checkbox yang berubah ikut", () => {
    const u = initialValues(USER_FIELDS, { id: "u", username: "budi", email: "", first_name: "", last_name: "", role: "VIEWER", is_active: true, date_joined: "x" });
    expect(buildBody(USER_FIELDS, { ...u, role: "ENGINEER" }, "edit", u)).toEqual({ body: { role: "ENGINEER" } });
    expect(buildBody(USER_FIELDS, { ...u, password: "baru-12345" }, "edit", u)).toEqual({ body: { password: "baru-12345" } });
    expect(buildBody(USER_FIELDS, { ...u, is_active: false }, "edit", u)).toEqual({ body: { is_active: false } });
  });
  it("bearing: kolom numerik dan tanggal yang dikosongkan menjadi null", () => {
    const b = initialValues(BEARING_FIELDS, { id: "b1", machine: "m1", position_label: "x", bearing_model: "M", ball_diameter_mm: "8.410", pitch_diameter_mm: "71.500", contact_angle_deg: "15.17", num_balls: 16, installed_at: "2026-01-02", status: "ACTIVE" });
    expect(b.num_balls).toBe("16");
    expect(buildBody(BEARING_FIELDS, { ...b, ball_diameter_mm: "", installed_at: "" }, "edit", b)).toEqual({ body: { ball_diameter_mm: null, installed_at: null } });
  });
  it("sensor: bearing hanya saat dibuat, diabaikan saat mengubah", () => {
    const s = initialValues(SENSOR_FIELDS, { id: "s1", bearing: "b1", sensor_type: "ACCELEROMETER", axis: "RADIAL", sample_rate_hz: 48000, source: "SIMULATED", mqtt_topic: "t" });
    expect(buildBody(SENSOR_FIELDS, { ...s, bearing: "b2", sample_rate_hz: "12000" }, "edit", s)).toEqual({ body: { sample_rate_hz: 12000 } });
    expect(SENSOR_FIELDS.find((f) => f.name === "bearing")?.createOnly).toBe(true);
  });
});
