"use client";

import Link from "next/link";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

const STEPS = [
  { key: "discover", label: "Discover", href: "/discover" },
  { key: "analyze", label: "Analyze", href: "/analysis" },
  { key: "propose", label: "Propose", href: "/proposals" },
  { key: "order", label: "Order", href: "/orders" },
  { key: "position", label: "Position", href: "/positions" },
  { key: "reflect", label: "Reflect", href: "/reflections" },
];

export function LifecycleBreadcrumb({ activeStep }: { activeStep: string }) {
  const activeIdx = STEPS.findIndex((s) => s.key === activeStep);

  return (
    <nav
      className="flex items-center gap-1 overflow-x-auto pb-1"
      aria-label="Trading lifecycle"
    >
      {STEPS.map((step, idx) => {
        const isActive = idx === activeIdx;
        const isCompleted = idx < activeIdx;
        const isFuture = idx > activeIdx;

        return (
          <div key={step.key} className="flex items-center gap-1">
            {idx > 0 && (
              <div
                className={cn(
                  "h-px w-4 shrink-0",
                  isCompleted || isActive
                    ? "bg-accent/40"
                    : "bg-border/30"
                )}
              />
            )}
            <Link
              href={step.href}
              className={cn(
                "flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                isActive &&
                  "border-accent/30 bg-accent/15 text-accent",
                isCompleted &&
                  "border-transparent bg-transparent text-muted-foreground hover:text-foreground",
                isFuture &&
                  "border-transparent bg-transparent text-muted-foreground/50 hover:text-muted-foreground"
              )}
            >
              {isCompleted && (
                <Check className="h-3 w-3 text-profit" />
              )}
              {step.label}
            </Link>
          </div>
        );
      })}
    </nav>
  );
}
