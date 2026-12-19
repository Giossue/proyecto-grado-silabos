"use client"

import { StatusBadge } from "@/components/domain/StatusBadge"
import { libraryStateLabel, libraryStateTone } from "@silabos/shared/lib/libraryStates"

export function LibraryStateBadge({ state }: { state: string }) {
  return <StatusBadge label={libraryStateLabel(state)} tone={libraryStateTone(state)} />
}
