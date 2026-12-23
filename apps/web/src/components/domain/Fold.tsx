import { useState, type ComponentProps } from "react"
import { cn } from "@/lib/utils"

type FoldProps = ComponentProps<"div"> & { open: boolean; entering?: boolean }

export function Fold({ open, entering = false, className, ...props }: FoldProps) {
  const [still, setStill] = useState(open && !entering)
  if (still && !open) setStill(false)

  return <div {...props} hidden={!open} data-fold={still ? "still" : "sliding"} className={cn("flex min-w-0 flex-col", className, !open && "hidden")} />
}
