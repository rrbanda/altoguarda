import {
  CheckCircle2,
  HelpCircle,
  AlertCircle,
  Minus,
} from "lucide-react";

export const THESIS_OUTCOMES = ["ALL", "CONFIRMED", "PARTIAL", "INVALIDATED", "INCONCLUSIVE"] as const;
export type ThesisFilter = (typeof THESIS_OUTCOMES)[number];

export const STATUSES = ["ALL", "SETTLED", "PENDING", "FAILED"] as const;
export type StatusFilter = (typeof STATUSES)[number];

export function thesisOutcomeConfig(outcome?: string) {
  switch (outcome?.toUpperCase()) {
    case "CONFIRMED":
      return { icon: CheckCircle2, color: "text-emerald-500", bg: "bg-emerald-500/10", border: "border-emerald-500/30", label: "Confirmed" };
    case "PARTIAL":
      return { icon: HelpCircle, color: "text-amber-500", bg: "bg-amber-500/10", border: "border-amber-500/30", label: "Partial" };
    case "INVALIDATED":
      return { icon: AlertCircle, color: "text-red-500", bg: "bg-red-500/10", border: "border-red-500/30", label: "Invalidated" };
    case "INCONCLUSIVE":
      return { icon: Minus, color: "text-muted-foreground", bg: "bg-muted", border: "border-border", label: "Inconclusive" };
    default:
      return { icon: HelpCircle, color: "text-muted-foreground", bg: "bg-muted", border: "border-border", label: outcome ?? "Unknown" };
  }
}

export function statusConfig(status: string) {
  switch (status) {
    case "SETTLED":
      return { color: "text-emerald-500", bg: "bg-emerald-500/10", label: "Settled" };
    case "PENDING":
      return { color: "text-amber-500", bg: "bg-amber-500/10", label: "Pending" };
    case "FAILED":
      return { color: "text-red-500", bg: "bg-red-500/10", label: "Failed" };
    default:
      return { color: "text-muted-foreground", bg: "bg-muted", label: status };
  }
}

export function rMultipleColor(r?: string): string {
  if (!r) return "text-muted-foreground";
  const n = parseFloat(r);
  if (n > 0) return "text-emerald-500";
  if (n < 0) return "text-red-500";
  return "text-muted-foreground";
}

export function formatR(r?: string): string {
  if (!r) return "—";
  const n = parseFloat(r);
  return `${n >= 0 ? "+" : ""}${n.toFixed(1)}R`;
}

export function formatReflectionPct(val?: string): string {
  if (!val) return "—";
  const n = parseFloat(val);
  return `${n >= 0 ? "+" : ""}${(n * 100).toFixed(1)}%`;
}
