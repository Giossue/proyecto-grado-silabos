"use client"

import { Info } from "lucide-react"
import type { SyllabusEvent } from "@/api/reviews"
import { Badge } from "@/components/ui/badge"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { formatDateDisplay } from "@/lib/dateDisplay"
import { eventText } from "@/lib/syllabusTimeline"

export function SyllabusHistoryBadge({ events }: { events: SyllabusEvent[] }) {
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge variant="neutral" asChild>
            <button type="button" className="cursor-help">
              {events.length === 1 ? "1 movimiento" : `${events.length} movimientos`}
              <Info aria-hidden="true" />
            </button>
          </Badge>
        </TooltipTrigger>
        <TooltipContent side="bottom">
          <ol className="flex flex-col gap-2 py-1">
            {[...events].reverse().map((event) => (
              <li key={`${event.revision_number}-${event.kind}`} className="flex flex-col">
                <span className="font-medium">{eventText(event)}</span>
                <span className="text-background/80">{formatDateDisplay(event.at)}</span>
              </li>
            ))}
          </ol>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
