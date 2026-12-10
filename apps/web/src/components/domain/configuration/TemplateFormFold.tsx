import { useState, type ComponentProps } from "react"
import { cn } from "@/lib/utils"

type TemplateFormFoldProps = ComponentProps<"div"> & { open: boolean }

export function TemplateFormFold({ open, className, ...props }: TemplateFormFoldProps) {
  const [still, setStill] = useState(open)
  if (still && !open) setStill(false)

  return <div {...props} hidden={!open} data-fold={still ? "still" : "sliding"} className={cn("flex min-w-0 flex-col", className, !open && "hidden")} />
}
