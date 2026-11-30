import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

const alertVariants = cva(
  "relative w-full rounded-xl border px-2.5 py-2 text-base grid has-[>svg]:grid-cols-[calc(var(--spacing)*4.5)_1fr] grid-cols-[0_1fr] has-[>svg]:gap-x-2 gap-y-0.5 items-start [&>svg]:size-4.5 [&>svg]:translate-y-0.5 [&>svg]:text-current",
  {
    variants: {
      variant: {
        default: "bg-card text-card-foreground",
        destructive:
          "bg-destructive-soft text-destructive-soft-foreground [&>svg]:text-current *:data-[slot=alert-description]:text-destructive-soft-foreground",
      },
      appearance: {
        default: "",
        plain: "rounded-none border-0 bg-transparent p-0",
      },
    },
    compoundVariants: [
      {
        variant: "destructive",
        appearance: "plain",
        class: "text-destructive-text *:data-[slot=alert-description]:text-destructive-text",
      },
    ],
    defaultVariants: {
      variant: "default",
      appearance: "default",
    },
  }
)

type AlertVariants = VariantProps<typeof alertVariants>

function Alert({
  className,
  variant,
  appearance,
  ...props
}: React.ComponentProps<"div"> & AlertVariants) {
  return (
    <div
      data-slot="alert"
      role={variant === "destructive" ? "alert" : undefined}
      className={cn(alertVariants({ variant, appearance }), className)}
      {...props}
    />
  )
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-title"
      className={cn(
        "col-start-2 line-clamp-1 min-h-4 font-medium tracking-tight",
        className
      )}
      {...props}
    />
  )
}

function AlertDescription({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-description"
      className={cn(
        "text-muted-foreground col-start-2 text-base [&_p]:leading-relaxed",
        className
      )}
      {...props}
    />
  )
}

export { Alert, AlertDescription, AlertTitle, alertVariants, type AlertVariants }
