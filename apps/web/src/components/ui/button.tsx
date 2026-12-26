"use client"

import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"


const OPENED =
  "aria-expanded:border-(--input-focus) aria-expanded:[box-shadow:var(--input-focus-shadow)] aria-expanded:[outline:var(--input-focus-outline)] aria-expanded:outline-offset-2"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-transparent bg-clip-padding text-base font-medium transition-interactive select-none outline-hidden active:not-aria-[haspopup]:translate-y-px focus-visible:border-ring focus-ring disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 shrink-0 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4.5",
  {
    variants: {
      variant: {
        default:
          "bg-button-primary text-button-primary-foreground hover:bg-button-primary/80",
        destructive:
          "bg-destructive text-destructive-foreground hover:bg-destructive/80 focus-visible:border-destructive-text [--focus-ring:var(--destructive-text)]",
        "destructive-outline": [
          "border-border bg-control text-destructive-text hover:bg-destructive/10 hover:text-destructive-text aria-expanded:bg-destructive/10 dark:border-input",
          OPENED,
        ],
        outline: [
          "border-border bg-control hover:bg-control-hover hover:text-foreground aria-expanded:bg-control-hover aria-expanded:text-foreground dark:border-input",
          OPENED,
        ],
        ghost: "hover:bg-foreground/10 hover:text-foreground aria-expanded:bg-foreground/10 aria-expanded:text-foreground",
        link: "text-primary-readable underline-offset-4 hover:underline",
        document: "bg-transparent text-inherit hover:bg-accent/50",
        dropzone:
          "border-2 border-dashed border-border bg-muted/20 hover:border-primary/60 hover:bg-muted/40 data-[dragging=true]:border-primary data-[dragging=true]:bg-primary/5 transition-[border-color,background-color,scale] data-[dragging=true]:scale-[1.01] motion-reduce:data-[dragging=true]:scale-100 aria-invalid:border-destructive/60 aria-invalid:bg-destructive/5",
      },
      size: {
        default: "h-(--control-height) px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        sm: "h-(--control-height-sm) rounded-md gap-1 px-2.5 text-[0.8rem] has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        icon: "size-(--control-height)",
        "icon-sm": "size-(--control-height-sm) rounded-md",
        "icon-lg": "size-(--control-height-lg)",
        row: "h-auto w-full items-start justify-start whitespace-normal px-2 py-2.5 text-left font-normal",
        inline:
          "h-auto max-w-full min-w-0 border-0 px-0 py-0 font-[inherit] text-[inherit]",
        dropzone: "h-auto min-h-32 w-full whitespace-normal p-4 font-normal",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

type ButtonVariants = VariantProps<typeof buttonVariants>

function Button({
  className,
  variant,
  size,
  asChild = false,
  disabled,
  ref,
  ...props
}: React.ComponentProps<"button"> &
  ButtonVariants & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      ref={ref}
      data-slot="button"
      data-variant={variant ?? undefined}
      data-size={size ?? undefined}
      disabled={disabled || undefined}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  )
}

export { Button, buttonVariants, type ButtonVariants }
