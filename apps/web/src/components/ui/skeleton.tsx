"use client"

import * as React from "react"
import { cn } from "cn"

import { holdSkeleton, SKELETON_DELAY_MS, skeletonDelay } from "@/lib/skeletonDelay"

const neverChanges = () => () => undefined

function Skeleton({ className, style, ...props }: React.ComponentProps<"div">) {
  const hydrating = React.useSyncExternalStore(neverChanges, () => false, () => true)
  const [delay] = React.useState(() => {
    const remaining = skeletonDelay()
    return hydrating ? SKELETON_DELAY_MS : remaining
  })
  React.useEffect(holdSkeleton, [])

  return (
    <div
      data-slot="skeleton"
      className={cn("skeleton-shine rounded-md bg-muted-foreground/25", className)}
      style={delay < SKELETON_DELAY_MS ? ({ "--skeleton-delay": `${Math.round(delay)}ms`, ...style } as React.CSSProperties) : style}
      {...props}
    />
  )
}

export { Skeleton }
