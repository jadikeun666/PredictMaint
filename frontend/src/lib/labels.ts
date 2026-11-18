import type { AlertAlertType } from "../generated/enums";

export const ALERT_TYPE_LABEL: Record<AlertAlertType, string> = {
  FAULT_DETECTED: "Fault terdeteksi",
  RUL_THRESHOLD: "Ambang RUL",
  SENSOR_CONFIG_MISSING: "Konfigurasi sensor hilang",
  SENSOR_OFFLINE: "Sensor offline",
  LOW_STOCK: "Stok rendah",
};
