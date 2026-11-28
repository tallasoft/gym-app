import * as React from "react";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="min-w-0">
        <h1 className="text-2xl leading-8 font-medium text-foreground sm:text-[28px] sm:leading-9">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

const TONO_PUNTO = {
  default: null,
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-destructive",
  info: "bg-info",
} as const;

/**
 * Indicador: etiqueta, cifra y detalle. El tono no pinta la tarjeta: solo añade un punto de
 * estado junto a la etiqueta, para que el color signifique algo.
 */
export function StatCard({
  label,
  value,
  hint,
  tone = "default",
  className,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tone?: keyof typeof TONO_PUNTO;
  className?: string;
}) {
  const punto = TONO_PUNTO[tone];
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col rounded-xl border border-border bg-card p-4 shadow-xs sm:p-5 dark:shadow-none",
        className,
      )}
    >
      <span className="flex min-w-0 items-center gap-2 text-[13px] leading-5 text-muted-foreground" title={label}>
        {punto && <span className={cn("size-1.5 shrink-0 rounded-full", punto)} aria-hidden />}
        <span className="truncate">{label}</span>
      </span>
      <p className="tabular mt-2 truncate font-mono text-[26px] leading-8 font-medium text-card-foreground">{value}</p>
      {hint && (
        <p className="mt-1 truncate text-xs leading-4 text-muted-foreground" title={typeof hint === "string" ? hint : undefined}>
          {hint}
        </p>
      )}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border px-6 py-12 text-center",
        className,
      )}
    >
      {icon && (
        <div className="mb-1 flex size-10 items-center justify-center rounded-lg bg-muted text-muted-foreground [&_svg]:size-5">
          {icon}
        </div>
      )}
      <p className="text-sm font-medium text-foreground">{title}</p>
      {description && <p className="max-w-sm text-[13px] leading-5 text-muted-foreground">{description}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
