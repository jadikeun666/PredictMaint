import type { AlertAlertType, AlertSeverity, BearingStatus, PredictionFaultClass, PredictionPredictionType, UserRole } from "../generated/enums";

export interface Page<T> { next: string | null; previous: string | null; results: T[] }
export interface User { id: string; username: string; email: string; first_name: string; last_name: string; role: UserRole; is_active: boolean; date_joined: string }
export interface Machine { id: string; name: string }
export interface Bearing { id: string; machine: string; position_label: string; bearing_model: string; status: BearingStatus }
export interface SparePart { id: string; sku: string; name: string }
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
