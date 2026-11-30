import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

const badgeVariants = cva(
  "inline-flex items-center justify-center rounded-full border border-transparent px-2 py-0.5 text-xs font-medium w-fit h-5 whitespace-nowrap shrink-0 [&>svg]:size-3 gap-1 [&>svg]:pointer-events-none focus-visible:border-ring focus-ring aria-invalid:ring-destructive/20 aria-invalid:border-destructive transition-interactive overflow-hidden",
  {
    variants: {
      size: { default: "", step: "size-7 p-0" },
      variant: {
        default:
          "bg-primary text-primary-foreground [a&]:hover:bg-primary/80",
        secondary:
          "bg-secondary text-secondary-foreground [a&]:hover:bg-secondary/80",
        destructive:
          "bg-destructive text-destructive-foreground [a&]:hover:bg-destructive/80 [--focus-ring:var(--destructive-text)]",
        neutral: "border-border bg-muted text-muted-foreground",
        info: "bg-info-soft text-info-soft-foreground [a&]:hover:bg-info/25",
        success: "bg-success-soft text-success-soft-foreground [a&]:hover:bg-success/20",
        warning: "bg-warning-soft text-warning-soft-foreground [a&]:hover:bg-warning/20",
        danger: "bg-destructive-soft text-destructive-soft-foreground [a&]:hover:bg-destructive/20",
        outline:
          "border-border text-foreground [a&]:hover:bg-muted [a&]:hover:text-muted-foreground",
      },
    },
    defaultVariants: {
      size: "default",
      variant: "default",
    },
  }
)

type BadgeVariants = VariantProps<typeof badgeVariants>

function Badge({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"span"> & BadgeVariants & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "span"

  return (
    <Comp
      data-slot="badge"
      className={cn(badgeVariants({ variant, size }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants, type BadgeVariants }
