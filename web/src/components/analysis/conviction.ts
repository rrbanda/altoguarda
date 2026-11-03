export interface ConvictionTheme {
  label: string;
  bg: string;
  text: string;
  ring: string;
}

const CONVICTION_THEMES: Record<string, ConvictionTheme> = {
  STRONG_BUY: {
    label: "Strong Buy",
    bg: "bg-emerald-500/10",
    text: "text-emerald-500",
    ring: "ring-emerald-500/30",
  },
  BUY: {
    label: "Buy",
    bg: "bg-emerald-400/10",
    text: "text-emerald-400",
    ring: "ring-emerald-400/30",
  },
  HOLD: {
    label: "Hold",
    bg: "bg-amber-500/10",
    text: "text-amber-400",
    ring: "ring-amber-400/30",
  },
  UNDERWEIGHT: {
    label: "Underweight",
    bg: "bg-orange-500/10",
    text: "text-orange-400",
    ring: "ring-orange-400/30",
  },
  SELL: {
    label: "Sell",
    bg: "bg-red-500/10",
    text: "text-red-500",
    ring: "ring-red-500/30",
  },
  REVIEW: {
    label: "Review",
    bg: "bg-slate-500/10",
    text: "text-slate-400",
    ring: "ring-slate-400/30",
  },
};

const DEFAULT_CONVICTION: ConvictionTheme = {
  label: "Pending",
  bg: "bg-muted",
  text: "text-muted-foreground",
  ring: "ring-border",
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
