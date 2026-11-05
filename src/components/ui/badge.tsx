import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.75 text-xs font-semibold whitespace-nowrap [&>svg]:size-3 ring-1 ring-inset transition-colors",
  {
    variants: {
      tone: {
        default: "bg-primary/15 text-primary ring-primary/25",
        success: "bg-success/15 text-success ring-success/30",
        warning:
          "bg-warning/15 text-[color-mix(in_oklch,var(--warning),black_30%)] dark:text-warning ring-warning/35",
        danger: "bg-destructive/15 text-destructive ring-destructive/25",
        info: "bg-info/15 text-info ring-info/30",
        muted: "bg-muted text-muted-foreground ring-border/80",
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
      {dot && <span className="size-1.5 rounded-full bg-current shrink-0" />}
      {children}
    </span>
  );
}

export { Badge, badgeVariants };
