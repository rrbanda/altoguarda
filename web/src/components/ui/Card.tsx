import { cn } from "@/lib/utils";

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  /** Use glass variant for elevated/floating cards */
  variant?: "default" | "glass";
  /** Disable hover lift effect */
  noHover?: boolean;
}

export function Card({
  children,
  className,
  variant = "default",
  noHover = false,
  ...props
}: CardProps) {
  return (
    <div
      className={cn(
        "rounded-2xl border p-6 transition-all duration-300",
        variant === "glass"
          ? "glass-card"
          : "border-border bg-card shadow-[var(--shadow-sm)]",
        !noHover &&
          "hover:shadow-[var(--shadow-md)] hover:border-[var(--glass-border)]",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-4 flex items-center justify-between", className)}>
      {children}
    </div>
  );
}

export function CardTitle({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <h3
      className={cn(
        "flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground",
        className
      )}
    >
      {children}
    </h3>
  );
}

export function CardValue({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mt-2 text-metric animate-count-up",
        className
      )}
    >
      {children}
    </div>
  );
}
