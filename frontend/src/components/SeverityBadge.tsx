import type { AlertSeverity } from "../generated/enums";

const SHAPE: Record<AlertSeverity, string> = {
  INFO: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16z",
  WARNING: "M12 3 2 21h20z",
  HIGH: "M12 2 22 12 12 22 2 12z",
  CRITICAL: "M8 2h8l6 6v8l-6 6H8l-6-6V8z",
};
export function SeverityBadge({ severity }: { severity: AlertSeverity }) {
  return (
    <span className={`badge sev-${severity.toLowerCase()}`}>
      <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path d={SHAPE[severity]} fill="currentColor" /></svg>
      {severity}
    </span>
  );
}
