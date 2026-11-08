export interface ConvictionTheme {
  label: string;
  bg: string;
  text: string;
  ring: string;
  glow: string;
}

const CONVICTION_THEMES: Record<string, ConvictionTheme> = {
  STRONG_BUY: {
    label: "Strong Buy",
    bg: "bg-emerald-500/15",
    text: "text-emerald-400",
    ring: "ring-emerald-500/40",
    glow: "shadow-[0_0_24px_-4px_rgba(16,185,129,0.35)]",
  },
  BUY: {
    label: "Buy",
    bg: "bg-emerald-400/12",
    text: "text-emerald-400",
    ring: "ring-emerald-400/35",
    glow: "shadow-[0_0_20px_-4px_rgba(52,211,153,0.25)]",
  },
  HOLD: {
    label: "Hold",
    bg: "bg-amber-500/12",
    text: "text-amber-400",
    ring: "ring-amber-400/35",
    glow: "shadow-[0_0_20px_-4px_rgba(245,158,11,0.25)]",
  },
  WAIT: {
    label: "Wait",
    bg: "bg-amber-600/10",
    text: "text-amber-500",
    ring: "ring-amber-500/30",
    glow: "shadow-[0_0_16px_-4px_rgba(217,119,6,0.2)]",
  },
  SELL: {
    label: "Sell",
    bg: "bg-orange-500/14",
    text: "text-orange-400",
    ring: "ring-orange-400/40",
    glow: "shadow-[0_0_20px_-4px_rgba(249,115,22,0.3)]",
  },
  STRONG_SELL: {
    label: "Strong Sell",
    bg: "bg-red-500/14",
    text: "text-red-400",
    ring: "ring-red-500/40",
    glow: "shadow-[0_0_24px_-4px_rgba(239,68,68,0.35)]",
  },
  AVOID_NEW_LONG: {
    label: "Avoid New Long",
    bg: "bg-red-400/12",
    text: "text-red-400",
    ring: "ring-red-400/35",
    glow: "shadow-[0_0_20px_-4px_rgba(248,113,113,0.25)]",
  },
  REVIEW_EXISTING: {
    label: "Review Position",
    bg: "bg-orange-500/14",
    text: "text-orange-400",
    ring: "ring-orange-400/40",
    glow: "shadow-[0_0_20px_-4px_rgba(249,115,22,0.3)]",
  },
  SHORT_CANDIDATE: {
    label: "Short Candidate",
    bg: "bg-violet-500/14",
    text: "text-violet-400",
    ring: "ring-violet-500/40",
    glow: "shadow-[0_0_24px_-4px_rgba(139,92,246,0.35)]",
  },
  REVIEW: {
    label: "Review",
    bg: "bg-slate-500/10",
    text: "text-slate-400",
    ring: "ring-slate-400/30",
    glow: "",
  },
  INCOMPLETE: {
    label: "Incomplete",
    bg: "bg-slate-500/10",
    text: "text-amber-500",
    ring: "ring-amber-500/30",
    glow: "",
  },
};

const DEFAULT_CONVICTION: ConvictionTheme = {
  label: "Pending",
  bg: "bg-muted",
  text: "text-muted-foreground",
  ring: "ring-border",
  glow: "",
};

export function getConviction(rating?: string): ConvictionTheme {
  if (!rating) return DEFAULT_CONVICTION;
  return CONVICTION_THEMES[rating.toUpperCase()] ?? DEFAULT_CONVICTION;
}

export function formatRatingWordmark(rating?: string): string {
  if (!rating) return "PENDING";
  return rating.replace(/_/g, " ");
}

export const DRAFT_PLAN_BUTTON_CLASS =
  "inline-flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2 text-sm font-medium text-foreground shadow-[var(--shadow-sm)] transition-colors hover:bg-muted/60 disabled:opacity-50 disabled:cursor-not-allowed";
