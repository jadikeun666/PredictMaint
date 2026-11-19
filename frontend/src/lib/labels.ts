import type { AlertAlertType, ExportJobExportType, ExportJobStatus, WorkOrderPriority, WorkOrderStatus } from "../generated/enums";

export const ALERT_TYPE_LABEL: Record<AlertAlertType, string> = {
  FAULT_DETECTED: "Fault terdeteksi",
  RUL_THRESHOLD: "Ambang RUL",
  SENSOR_CONFIG_MISSING: "Konfigurasi sensor hilang",
  SENSOR_OFFLINE: "Sensor offline",
  LOW_STOCK: "Stok rendah",
};

export const PRIORITY_CLASS: Record<WorkOrderPriority, string> = { LOW: "sev-info", MEDIUM: "sev-warning", HIGH: "sev-high", URGENT: "sev-critical" };
export const STATUS_CLASS: Record<WorkOrderStatus, string> = { DRAFT: "st-draft", SCHEDULED: "st-scheduled", IN_PROGRESS: "st-progress", COMPLETED: "st-done", CANCELLED: "st-cancelled" };

export const EXPORT_TYPE_LABEL: Record<ExportJobExportType, string> = { DIAGNOSTIC_PDF: "Laporan diagnostik (PDF)", HISTORY_EXCEL: "Riwayat (Excel)" };
export const EXPORT_STATUS_CLASS: Record<ExportJobStatus, string> = { PENDING: "st-draft", RUNNING: "st-progress", COMPLETED: "st-done", FAILED: "st-failed" };
