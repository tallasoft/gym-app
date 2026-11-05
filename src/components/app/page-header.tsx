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
    <div className={cn("flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="min-w-0">
        <h1 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl lg:text-3xl">{title}</h1>
        {description && <p className="mt-1 text-xs text-muted-foreground sm:text-sm">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "default",
  className,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: "default" | "success" | "warning" | "danger" | "info";
  className?: string;
}) {
  const toneCls = {
    default: "bg-primary/15 text-primary border border-primary/20",
    success: "bg-success/15 text-success border border-success/20",
    warning: "bg-warning/15 text-warning border border-warning/25",
    danger: "bg-destructive/15 text-destructive border border-destructive/20",
    info: "bg-info/15 text-info border border-info/20",
  }[tone];

  return (
    <div
      className={cn(
        "group relative flex flex-col justify-between rounded-2xl border border-border/80 bg-card p-4 sm:p-4.5 shadow-sm transition-all duration-200 hover:shadow-md hover:border-border min-w-0",
        className
      )}
    >
      {/* Fila superior: Etiqueta + Icono */}
      <div className="flex items-center justify-between gap-2">
        <span
          className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground truncate"
          title={label}
        >
          {label}
        </span>
        {icon && (
          <div
            className={cn(
              "flex size-8 shrink-0 items-center justify-center rounded-xl shadow-2xs transition-transform duration-200 group-hover:scale-105 [&_svg]:size-4",
              toneCls
            )}
          >
            {icon}
          </div>
        )}
      </div>

      {/* Fila central: Monto o Número a ancho completo */}
      <div className="my-2">
        <p className="tabular truncate text-2xl sm:text-[26px] font-extrabold tracking-tight text-card-foreground">
          {value}
        </p>
      </div>

      {/* Fila inferior: Detalle o tendencia */}
      {hint && (
        <p
          className="text-[11px] font-medium text-muted-foreground truncate leading-tight"
          title={typeof hint === "string" ? hint : undefined}
        >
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
    <div className={cn("flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-dashed border-border/80 px-6 py-14 text-center bg-card/50", className)}>
      {icon && (
        <div className="mb-1 flex size-12 items-center justify-center rounded-2xl bg-muted/80 text-muted-foreground [&_svg]:size-6 shadow-2xs">
          {icon}
        </div>
      )}
      <p className="text-sm font-bold text-foreground">{title}</p>
      {description && <p className="max-w-sm text-xs text-muted-foreground leading-relaxed">{description}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
