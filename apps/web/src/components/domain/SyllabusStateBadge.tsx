import { StatusBadge } from "@/components/domain/StatusBadge"
import { visibleStatusHint, visibleStatusLabel, visibleStatusTone } from "@silabos/shared/lib/syllabusVisibleStatus"

/** El estado del sílabo tal como lo ve cualquier rol, con una «i» que explica dónde está y qué falta. */
export function SyllabusStateBadge({ status }: { status: string }) {
  return <StatusBadge label={visibleStatusLabel(status)} tone={visibleStatusTone(status)} hint={visibleStatusHint(status)} />
}
