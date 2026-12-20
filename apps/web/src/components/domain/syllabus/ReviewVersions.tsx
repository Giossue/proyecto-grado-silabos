"use client"

import { useMemo } from "react"
import { type ReviewDetail, type ReviewTimelineEvent } from "@/api/reviews"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { formatDateDisplay } from "@/lib/dateDisplay"
import { libraryCommentLines } from "@/lib/reviewComment"
import { cn } from "@/lib/utils"

export type Version = { id: string; number: number; at: string; by: string | null; current: boolean; events: ReviewTimelineEvent[] }

export const versionsOf = (data: ReviewDetail | null): Version[] => {
  if (!data) return []
  const newest = Math.max(...data.history.map((item) => item.number))

  return data.history
    .map((item) => {
      const events = data.timeline.filter((event) => event.revision_id === item.id)
      const sent = events.find((event) => event.kind === "enviado")

      return {
        id: item.id,
        number: item.number,
        at: sent?.at ?? item.submitted_at,
        by: sent?.by ?? item.submitted_by,
        current: item.number === newest,
        events: events.filter((event) => event.kind !== "enviado").sort((left, right) => left.at.localeCompare(right.at)),
      }
    })
    .sort((left, right) => right.number - left.number)
}

export const selectedOf = (versions: Version[], data: ReviewDetail | null): Version | null => versions.find((version) => version.id === data?.revision.id) ?? null

const time = (value: string): string => formatDateDisplay(value, { hour: "2-digit", minute: "2-digit", hour12: false })

const capitalized = (value: string): string => value.charAt(0).toUpperCase() + value.slice(1)

const eventText = (event: ReviewTimelineEvent): string =>
  ({
    enviado: "El docente envió el sílabo",
    biblioteca_verifico: "Biblioteca firmó la bibliografía",
    coordinacion_aprobo: "Coordinación aprobó y envió a Biblioteca",
    correccion: "Coordinación solicitó correcciones",
    devuelto_biblioteca: "Biblioteca solicitó correcciones",
    aprobado: event.by ? "Coordinación aprobó el sílabo" : "Sílabo aprobado",
    docente_firmo: "Docente firmó y finalizó",
  })[event.kind]

const versionLabel = (version: Version): string => {
  if (version.events.some((event) => event.kind === "aprobado") && !version.events.some((event) => event.kind === "devuelto_biblioteca")) return "Aprobada"
  return version.number === 1 ? "Primer envío" : "Corregida tras observaciones"
}


type ReviewVersionsProps = { data: ReviewDetail; selectedId: string; onSelect: (id: string) => void }

export function ReviewVersions({ data, selectedId, onSelect }: ReviewVersionsProps) {
  const versions = useMemo(() => versionsOf(data), [data])
  const days = useMemo(() => {
    const groups: Array<{ label: string; versions: Version[] }> = []
    for (const version of versions) {
      const label = formatDateDisplay(version.at, { weekday: "long", day: "numeric", month: "long" })
      const last = groups.at(-1)
      if (last?.label === label) last.versions.push(version)
      else groups.push({ label, versions: [version] })
    }
    return groups
  }, [versions])

  return (
    <div className="flex flex-col gap-1 px-4 pb-4">
      {days.map((day) => (
        <section key={day.label} className="flex flex-col gap-1">
          <h3 className="pt-3 pb-1 text-sm text-muted-foreground">{capitalized(day.label)}</h3>
          {day.versions.map((version) => (
            <div key={version.id} className="flex flex-col">
              <Button
                type="button"
                variant="ghost"
                className={cn(
                  "h-auto w-full flex-col items-start justify-start gap-0.5 rounded-md border border-transparent px-3 py-2 text-left text-sm font-normal whitespace-normal",
                  version.id === selectedId && "border-ring bg-accent",
                )}
                aria-current={version.id === selectedId ? "true" : undefined}
                onClick={() => onSelect(version.id)}
              >
                <span className="flex w-full items-center justify-between gap-2">
                  <span className="font-medium">
                    Versión {version.number} · {versionLabel(version)}
                  </span>
                  {version.current ? <Badge variant="secondary">Versión actual</Badge> : null}
                </span>
                <span className="text-muted-foreground">{time(version.at)}</span>
              </Button>
              {version.events.length ? (
                <ul className="ml-5 flex flex-col gap-2 border-l py-2 pl-4 text-sm">
                  {version.events.map((event, index) => (
                    <li key={`${event.kind}-${index}`} className="flex flex-col">
                      <span>{eventText(event)}</span>
                      {event.comment && event.kind === "devuelto_biblioteca" ? (
                        <ul className="list-disc pl-4 text-muted-foreground">
                          {libraryCommentLines(event.comment).map((line) => (
                            <li key={line}>{line}</li>
                          ))}
                        </ul>
                      ) : event.comment ? (
                        <span className="text-muted-foreground">«{event.comment}»</span>
                      ) : null}
                      <span className="text-xs text-muted-foreground">{time(event.at)}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ))}
        </section>
      ))}
    </div>
  )
}
