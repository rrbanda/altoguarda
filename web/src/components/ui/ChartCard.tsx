import { cn } from "@/lib/utils";
import { Card, CardTitle } from "./Card";

interface ChartCardProps {
  title: string;
  subtitle?: string;
  legend?: React.ReactNode;
  height?: string;
  children: React.ReactNode;
  className?: string;
}

export function ChartCard({
  title,
  subtitle,
  legend,
  height = "h-[220px]",
  children,
  className,
}: ChartCardProps) {
  return (
    <Card className={cn("relative overflow-hidden", className)}>
      <div className="flex items-baseline justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <CardTitle>{title}</CardTitle>
          {subtitle && (
            <span className="text-[10px] text-muted-foreground">{subtitle}</span>
          )}
        </div>
        {legend}
      </div>
      <div className={cn("mt-3", height)}>{children}</div>
    </Card>
  );
}
