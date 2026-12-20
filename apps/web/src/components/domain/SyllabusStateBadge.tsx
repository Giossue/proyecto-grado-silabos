import { StatusBadge } from "@/components/domain/StatusBadge"
import { visibleStatusLabel, visibleStatusTone } from "@silabos/shared/lib/syllabusVisibleStatus"

/** El estado del sílabo tal como lo ve cualquier rol: dice dónde está y quién pidió la corrección. */
export function SyllabusStateBadge({ status }: { status: string }) {
  return <StatusBadge label={visibleStatusLabel(status)} tone={visibleStatusTone(status)} />
}
