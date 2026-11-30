import { IconChecklist, IconBuilding, IconCalendarWeek, IconAlertCircle, IconClipboardCheck, IconSignature, IconFiles, IconBooks, IconMessage, IconEdit, IconUsers, type TablerIcon } from "@tabler/icons-react"
import type { DashboardMetric } from "@/api/dashboard"
import { StatTile } from "@/components/domain/StatTile"

const icons: Record<string, TablerIcon> = {
  progress: IconChecklist,
  days_left: IconCalendarWeek,
  careers_without_convocation: IconBuilding,
  not_started: IconEdit,
  in_review: IconClipboardCheck,
  pending: IconFiles,
  correction_requested: IconAlertCircle,
  teachers_pending: IconUsers,
  library_pending: IconBooks,
  library_signed: IconSignature,
  library_commented: IconMessage,
}

export function MetricTiles({ metrics }: { metrics: DashboardMetric[] }) {
  return (
    <div data-tour="metrics" className="grid grid-cols-2 gap-3 sm:grid-cols-3 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2">
      {metrics.slice(0, 3).map((metric) => (
        <StatTile key={metric.key} label={metric.label} value={metric.value} suffix={metric.suffix ?? undefined} hint={metric.hint} icon={icons[metric.key]} />
      ))}
    </div>
  )
}
