"use client"

import * as React from "react"
import { cn } from "cn"
import { IconSearch } from "@tabler/icons-react"

import { useFieldControl } from "@/components/ui/field-context"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  const control = useFieldControl(props["aria-describedby"])
  const classes = cn(
    "file:text-foreground placeholder:text-muted-foreground h-(--control-height) w-full min-w-0 rounded-lg border border-input bg-control px-2.5 py-1 text-base outline-hidden field-states file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 disabled:caret-transparent md:text-sm dark:disabled:bg-input/80",
    "aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40",
    "[&::-webkit-search-cancel-button]:appearance-none",
    type === "search" && "pl-9",
    className
  )
  const input = (
    <input
      type={type}
      data-slot="input"
      className={classes}
      {...props}
      {...control}
    />
  )

  if (type !== "search") return input

  return (
    <div className="relative w-full min-w-0">
      <IconSearch
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      {input}
    </div>
  )
}

export { Input }
