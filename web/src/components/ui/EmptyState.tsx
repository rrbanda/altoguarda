import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  actionHref?: string;
  /** Optional secondary action */
  secondaryLabel?: string;
  secondaryHref?: string;
  /** Visual mood — affects icon background color */
  mood?: "neutral" | "info" | "success" | "waiting";
  /** Compact mode for inline/card usage */
  compact?: boolean;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  actionHref,
  secondaryLabel,
  secondaryHref,
  mood = "neutral",
  compact = false,
}: EmptyStateProps) {
  const moodStyles = {
    neutral: "bg-muted/60 ring-border text-muted-foreground",
    info: "bg-accent/10 ring-accent/20 text-accent",
    success: "bg-profit/10 ring-profit/20 text-profit",
    waiting: "bg-regime-moderate/10 ring-regime-moderate/20 text-regime-moderate",
  };

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center animate-fade-up",
        compact ? "py-10" : "py-20"
      )}
    >
      {Icon && (
        <div
          className={cn(
            "mb-5 rounded-2xl p-5 ring-1 transition-transform duration-500 hover:scale-105",
            moodStyles[mood]
          )}
        >
          <Icon className={cn("h-8 w-8", compact && "h-6 w-6")} />
        </div>
      )}
      <h3 className={cn("mb-2 font-semibold", compact ? "text-base" : "text-lg")}>
        {title}
      </h3>
      <p
        className={cn(
          "max-w-sm text-muted-foreground leading-relaxed",
          compact ? "text-xs mb-5" : "text-sm mb-8"
        )}
      >
        {description}
      </p>
      <div className="flex items-center gap-3">
        {actionLabel && actionHref && (
          <Link
            href={actionHref}
            className="rounded-xl bg-accent px-5 py-2.5 text-sm font-medium text-accent-foreground shadow-[var(--shadow-sm)] transition-all hover:shadow-[var(--shadow-md)] hover:brightness-110 active:scale-[0.98]"
          >
            {actionLabel}
          </Link>
        )}
        {secondaryLabel && secondaryHref && (
          <Link
            href={secondaryHref}
            className="rounded-xl border border-border px-5 py-2.5 text-sm font-medium text-muted-foreground transition-all hover:bg-muted/60 hover:text-foreground active:scale-[0.98]"
          >
            {secondaryLabel}
          </Link>
        )}
      </div>
    </div>
  );
}

/** A horizontal step-by-step guide shown below empty states */
export function GettingStartedSteps({
  steps,
  currentStep = 0,
}: {
  steps: { label: string; description: string; href?: string; done?: boolean }[];
  currentStep?: number;
}) {
  return (
    <div className="mx-auto max-w-2xl px-4 pb-8">
      <div className="relative flex items-start justify-between">
        {/* Connecting line */}
        <div className="absolute top-4 left-4 right-4 h-px bg-border" />
        <div
          className="absolute top-4 left-4 h-px bg-accent transition-all duration-700"
          style={{
            width: `${steps.length > 1 ? (currentStep / (steps.length - 1)) * 100 : 0}%`,
            maxWidth: "calc(100% - 32px)",
          }}
        />

        {steps.map((step, i) => {
          const isActive = i === currentStep;
          const isDone = step.done || i < currentStep;

          const stepContent = (
            <>
              <div
                className={cn(
                  "flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold transition-all duration-300",
                  isDone
                    ? "bg-accent text-accent-foreground shadow-[var(--glow-accent)]"
                    : isActive
                      ? "bg-accent/20 text-accent ring-2 ring-accent/40"
                      : "bg-muted text-muted-foreground"
                )}
              >
                {isDone ? "✓" : i + 1}
              </div>
              <p
                className={cn(
                  "mt-2 text-xs font-medium max-w-[100px]",
                  isActive ? "text-foreground" : "text-muted-foreground"
                )}
              >
                {step.label}
              </p>
              <p className="mt-0.5 text-[10px] text-muted-foreground max-w-[120px] hidden sm:block">
                {step.description}
              </p>
            </>
          );

          if (step.href) {
            return (
              <Link
                key={i}
                href={step.href}
                className="relative z-10 flex flex-col items-center text-center group cursor-pointer"
              >
                {stepContent}
              </Link>
            );
          }

          return (
            <div
              key={i}
              className="relative z-10 flex flex-col items-center text-center"
            >
              {stepContent}
            </div>
          );
        })}
      </div>
    </div>
  );
}
