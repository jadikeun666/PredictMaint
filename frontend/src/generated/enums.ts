// GENERATED oleh scripts/gen-enums.py dari model Django. JANGAN diedit tangan.

export const AlertAlertType = ["FAULT_DETECTED", "RUL_THRESHOLD", "SENSOR_CONFIG_MISSING", "SENSOR_OFFLINE", "LOW_STOCK"] as const;
export type AlertAlertType = (typeof AlertAlertType)[number];

export const AlertSeverity = ["INFO", "WARNING", "HIGH", "CRITICAL"] as const;
export type AlertSeverity = (typeof AlertSeverity)[number];

export const BearingStatus = ["ACTIVE", "RETIRED"] as const;
export type BearingStatus = (typeof BearingStatus)[number];

export const ExportJobExportType = ["DIAGNOSTIC_PDF", "HISTORY_EXCEL"] as const;
export type ExportJobExportType = (typeof ExportJobExportType)[number];

export const ExportJobStatus = ["PENDING", "RUNNING", "COMPLETED", "FAILED"] as const;
export type ExportJobStatus = (typeof ExportJobStatus)[number];

export const MachineCriticality = ["LOW", "MEDIUM", "HIGH"] as const;
export type MachineCriticality = (typeof MachineCriticality)[number];

export const PredictionFaultClass = ["HEALTHY", "INNER_RACE", "OUTER_RACE", "BALL", "UNKNOWN"] as const;
export type PredictionFaultClass = (typeof PredictionFaultClass)[number];

export const PredictionPredictionType = ["CLASSIFICATION", "RUL"] as const;
export type PredictionPredictionType = (typeof PredictionPredictionType)[number];

export const SensorAxis = ["RADIAL", "AXIAL"] as const;
export type SensorAxis = (typeof SensorAxis)[number];

export const SensorSensorType = ["ACCELEROMETER"] as const;
export type SensorSensorType = (typeof SensorSensorType)[number];

export const SensorSource = ["SIMULATED", "HARDWARE"] as const;
export type SensorSource = (typeof SensorSource)[number];

export const StockMovementMovementType = ["RECEIPT", "ISSUE", "ADJUSTMENT"] as const;
export type StockMovementMovementType = (typeof StockMovementMovementType)[number];

export const UserRole = ["ADMIN", "ENGINEER", "TECHNICIAN", "VIEWER"] as const;
export type UserRole = (typeof UserRole)[number];

export const VibrationWindowSourceDataset = ["CWRU", "PU", "IMS", "SIMULATED_SYNTHETIC", "HARDWARE"] as const;
export type VibrationWindowSourceDataset = (typeof VibrationWindowSourceDataset)[number];

export const WorkOrderPriority = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;
export type WorkOrderPriority = (typeof WorkOrderPriority)[number];

export const WorkOrderStatus = ["DRAFT", "SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED"] as const;
export type WorkOrderStatus = (typeof WorkOrderStatus)[number];
