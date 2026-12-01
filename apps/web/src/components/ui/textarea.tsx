"use client"

import * as React from "react"
import { cn } from "cn"

import { useFieldControl } from "@/components/ui/field-context"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  const control = useFieldControl(props["aria-describedby"])

  return (
    <textarea
      data-slot="textarea"
      spellCheck
      lang="es"
      className={cn(
        "placeholder:text-muted-foreground flex field-sizing-content min-h-16 w-full rounded-lg border border-input bg-control px-2.5 py-2 text-base outline-hidden field-states disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 disabled:caret-transparent md:text-base dark:disabled:bg-input/80 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40",
        className
      )}
      {...props}
      {...control}
    />
  )
}

export { Textarea }
