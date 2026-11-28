import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex h-5 items-center gap-1.5 rounded-md px-2 text-xs font-medium whitespace-nowrap [&>svg]:size-3 transition-colors",
  {
    variants: {
      tone: {
        default: "bg-primary/12 text-[color-mix(in_oklch,var(--primary),black_25%)] dark:text-primary",
        success: "bg-success/12 text-[color-mix(in_oklch,var(--success),black_15%)] dark:text-success",
        warning:
          "bg-warning/15 text-[color-mix(in_oklch,var(--warning),black_35%)] dark:text-warning",
        danger: "bg-destructive/10 text-destructive",
        info: "bg-info/12 text-info",
        muted: "bg-muted text-muted-foreground",
        outline: "bg-transparent text-foreground ring-1 ring-inset ring-border",
      },
    },
    defaultVariants: { tone: "default" },
  },
);

function Badge({
  className,
  tone,
  dot,
  children,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants> & { dot?: boolean }) {
  return (
    <span data-slot="badge" className={cn(badgeVariants({ tone }), className)} {...props}>
      {dot && <span className="size-1.5 rounded-full bg-current shrink-0" />}
      {children}
    </span>
  );
}

export { Badge, badgeVariants };
