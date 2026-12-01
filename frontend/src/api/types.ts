import type { MachineCriticality, SensorAxis, SensorSensorType, SensorSource } from "../generated/enums";
import type { AlertAlertType, AlertSeverity, BearingStatus, ExportJobExportType, ExportJobStatus, PredictionFaultClass, PredictionPredictionType, StockMovementMovementType, UserRole, WorkOrderPriority, WorkOrderStatus } from "../generated/enums";

export interface Page<T> { next: string | null; previous: string | null; results: T[] }
export interface User { id: string; username: string; email: string; first_name: string; last_name: string; role: UserRole; is_active: boolean; date_joined: string }
export interface Machine { id: string; name: string; location: string; machine_type: string; criticality: MachineCriticality; created_at: string }
export interface Bearing {
  id: string; machine: string; position_label: string; bearing_model: string; status: BearingStatus;
  ball_diameter_mm: string | null; pitch_diameter_mm: string | null; contact_angle_deg: string | null; num_balls: number | null; installed_at: string | null;
}
export interface SparePart {
  id: string; sku: string; name: string; quantity_on_hand: number; reorder_point: number; reorder_quantity: number;
  unit_cost: string | null; supplier: string | null;
}
export interface Alert {
  id: string; bearing: string | null; spare_part: string | null; alert_type: AlertAlertType; severity: AlertSeverity;
  related_prediction: string | null; triggered_at: string; last_seen_at: string; resolved_at: string | null; resolved_by: string | null;
}
// Desimal dari API berupa string; ditampilkan apa adanya (skala asli).
export interface Prediction {
  id: string; window: string | null; bearing: string; prediction_type: PredictionPredictionType; fault_class: PredictionFaultClass | null;
  classification_confidence: string | null; predicted_rul_hours: string | null;
  rul_confidence_band_low_hours: string | null; rul_confidence_band_high_hours: string | null; model_version: string; predicted_at: string;
}

export interface WorkOrderPart { id: string; spare_part: string; spare_part_sku: string; quantity_required: number; quantity_reserved: number }
export interface WorkOrder {
  id: string; bearing: string; alert: string | null; status: WorkOrderStatus; priority: WorkOrderPriority;
  scheduled_start: string | null; scheduled_end: string | null; actual_start: string | null; actual_end: string | null;
  assigned_technician: string | null; notes: string; created_at: string; parts: WorkOrderPart[];
}
// Bentuk bar dari gantt.md (addendum 2026-10-08); dikunci oleh scripts/smoke-schedule.mjs terhadap data nyata.
export interface GanttBar {
  id: string; bearing_id: string; bearing_position_label: string; status: WorkOrderStatus; priority: WorkOrderPriority; priority_rank: number;
  scheduled_start: string; scheduled_end: string; assigned_technician: { id: string; name: string } | null; label: string;
  in_conflict: boolean; conflicts_with: string[];
}
export interface Gantt { range: { start: string; end: string }; machines: { id: string; name: string; criticality: string; work_orders: GanttBar[] }[] }

export interface StockMovement {
  id: string; spare_part: string; spare_part_sku: string; movement_type: StockMovementMovementType; quantity: number;
  reference_work_order: string | null; timestamp: string; reason: string | null;
}

export interface ExportJob {
  id: string; export_type: ExportJobExportType; requested_by: string;
  params: { start: string; end: string; bearing_id?: string; machine_ids?: string[]; bearing_ids?: string[] };
  status: ExportJobStatus; requested_at: string; completed_at: string | null; download_url: string | null;
}

export interface Sensor {
  id: string; bearing: string; sensor_type: SensorSensorType; axis: SensorAxis; sample_rate_hz: number; source: SensorSource; mqtt_topic: string;
}
