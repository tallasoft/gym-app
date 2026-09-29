import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap [&>svg]:size-3 ring-1 ring-inset",
  {
    variants: {
      tone: {
        default: "bg-primary/10 text-primary ring-primary/20",
        success: "bg-success/10 text-success ring-success/25",
        warning: "bg-warning/15 text-[color-mix(in_oklch,var(--warning),black_35%)] dark:text-warning ring-warning/30",
        danger: "bg-destructive/10 text-destructive ring-destructive/20",
        info: "bg-info/10 text-info ring-info/25",
        muted: "bg-muted text-muted-foreground ring-border",
        outline: "bg-transparent text-foreground ring-border",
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
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export { Badge, badgeVariants };
