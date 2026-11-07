"use client";

interface BarMarker {
  pct: number;
}

interface Props {
  label: string;
  value: string;
  sub?: string;
  barPct?: number;
  barStatus?: "ok" | "warning" | "critical";
  markers?: BarMarker[];
}

export function RiskMetricCard({ label, value, sub, barPct, barStatus = "ok", markers }: Props) {
  return (
    <div className="risk-metric">
      <div className="risk-metric__label">{label}</div>
      <div className="risk-metric__value">{value}</div>
      {sub && <div className="risk-metric__sub">{sub}</div>}
      {barPct != null && (
        <div className="risk-metric__bar">
          <div
            className={`risk-metric__bar-fill risk-metric__bar-fill--${barStatus}`}
            style={{ width: `${Math.min(barPct, 100)}%` }}
          />
          {markers?.map((m, i) => (
            <div
              key={i}
              className="risk-metric__bar-marker"
              style={{ left: `${Math.min(m.pct, 100)}%` }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
