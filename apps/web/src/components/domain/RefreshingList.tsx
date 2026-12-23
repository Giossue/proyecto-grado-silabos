import type { ReactNode } from "react"
import { cn } from "@/lib/utils"

export function RefreshingList({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <div aria-busy={busy || undefined} data-refreshing={busy ? "" : undefined} className={cn("min-w-0 transition-opacity duration-150", busy && "opacity-50 delay-200")}>
      {children}
    </div>
  )
}
