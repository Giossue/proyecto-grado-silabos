"use client"

import { IconTooltip } from "@/components/domain/IconTooltip"
import { StatusBadge } from "@/components/domain/StatusBadge"
import { libraryStateLabel, libraryStateTone } from "@silabos/shared/lib/libraryStates"

export function LibraryStateBadge({ state, note }: { state: string; note?: string | null }) {
  const badge = <StatusBadge label={libraryStateLabel(state)} tone={libraryStateTone(state)} />
  if (!note) return badge
  return (
    <IconTooltip label={note}>
      <span className="inline-flex rounded-full outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50" tabIndex={0}>
        {badge}
      </span>
    </IconTooltip>
  )
}
