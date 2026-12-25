"use client"

import { ArrowLeft, CalendarRange } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Fragment, type ReactNode } from "react"
import { CardArrow } from "@/components/domain/CardArrow"
import { ClientFilterBar } from "@/components/domain/ClientFilterBar"
import { EmptyState } from "@/components/domain/EmptyState"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { PageFrame } from "@/components/domain/PageFrame"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { useClientFilter } from "@/composables/useClientFilter"
import { formatDateDisplay } from "@/lib/dateDisplay"
import { goBack } from "@/lib/goBack"
import { activateRow, cardTitleClass, clickableCardClass, highlightCardClass } from "@/lib/rowActivation"

export type HistoryPeriod = {
  id: string
  code: string
  starts_on: string
  ends_on: string
  syllabi_count: number
  /** Lo que ese rol gana con saber además de la cantidad: sus carreras. */
  detail?: string
}

const NO_PERIODS: HistoryPeriod[] = []

const GRID = "grid gap-4 sm:grid-cols-2 xl:grid-cols-3"

const searchable = (period: HistoryPeriod): string[] => [period.code]

export const syllabiText = (count: number): string => (count === 1 ? "1 sílabo" : `${count} sílabos`)

const day = (value: string): string => formatDateDisplay(value, { dateStyle: "medium" })

/** El código se parte solo por sus espacios: «SEPTIEMBRE-MAYO» y «2026-2027» quedan enteros. */
const PeriodCode = ({ code }: { code: string }) =>
  code.split(" ").map((word, index) => (
    <Fragment key={index}>
      {index > 0 ? " " : null}
      <span className="whitespace-nowrap">{word}</span>
    </Fragment>
  ))

type HistoryPeriodsProps = {
  /** La dirección del historial de ese rol; cada tarjeta le agrega su período. */
  path: string
  periods: HistoryPeriod[] | null
  error: string | null
  onRetry: () => void
}

/** Entrada de «Historial», igual para Docente, Coordinación y Biblioteca: una tarjeta por período. */
export function HistoryPeriods({ path, periods, error, onRetry }: HistoryPeriodsProps) {
  const router = useRouter()
  const filter = useClientFilter(periods ?? NO_PERIODS, searchable, undefined, true)
  const address = (period: HistoryPeriod): string => `${path}?${new URLSearchParams({ period: period.id })}`

  return (
    <PageFrame title="Historial" size="wide" loading={!periods && !error}>
      {error ? (
        <LoadErrorState message={error} onRetry={onRetry} />
      ) : !periods ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-(--control-height) w-full sm:max-w-96" />
          <div data-skeleton="history-periods" aria-hidden="true" className={GRID}>
            {[0, 1, 2].map((card) => (
              <Card key={card}>
                <div className="flex items-start gap-3 px-(--card-spacing)">
                  <Skeleton className="size-11 rounded-lg" />
                  <div className="flex flex-1 flex-col gap-2">
                    <Skeleton className="h-5 w-48 max-w-full" />
                    <Skeleton className="h-4 w-36 max-w-full" />
                  </div>
                </div>
                <div className="mx-(--card-spacing) border-t pt-3">
                  <Skeleton className="h-5 w-32" />
                </div>
              </Card>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <ClientFilterBar filter={filter} inputId="history-periods-search" label="Buscar período" placeholder="Buscar período" />
          {filter.items.length === 0 ? (
            <EmptyState title={filter.active ? "Ningún período coincide con la búsqueda" : "No hay sílabos de períodos anteriores"} />
          ) : (
            <ul data-tour="history-periods" aria-label="Períodos anteriores" className={GRID}>
              {filter.items.map((period) => (
                <li key={period.id}>
                  <Card className={`${clickableCardClass} ${highlightCardClass} h-full justify-between`} onClick={(event) => activateRow(event.nativeEvent, () => router.push(address(period)))}>
                    <div className="flex items-start gap-3 px-(--card-spacing)">
                      <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary-readable">
                        <CalendarRange className="size-5.5" aria-hidden="true" />
                      </span>
                      <div className="flex min-w-0 flex-col gap-1">
                        <h2 data-slot="card-title" className="font-heading leading-snug font-medium">
                          <Link href={address(period)} className={`${cardTitleClass} rounded-xs outline-hidden focus-ring`}>
                            <PeriodCode code={period.code} />
                          </Link>
                        </h2>
                        <p className="text-sm text-muted-foreground">
                          <time dateTime={period.starts_on}>{day(period.starts_on)}</time> – <time dateTime={period.ends_on}>{day(period.ends_on)}</time>
                        </p>
                      </div>
                    </div>
                    <p className="mx-(--card-spacing) flex items-center gap-2 border-t pt-3">
                      <span>
                        <span className="font-medium">{syllabiText(period.syllabi_count)}</span>
                        {period.detail ? <span className="text-muted-foreground"> · {period.detail}</span> : null}
                      </span>
                      <CardArrow />
                    </p>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </PageFrame>
  )
}

type HistoryPeriodFrameProps = {
  title: string | null
  /** Debajo del título: el período cuando el título es una carrera, o la carrera cuando es una sola. */
  description?: string
  back: { href: string; label: string }
  loading: boolean
  children: ReactNode
}

/** Lo que se abre desde una tarjeta: los sílabos de un período o sus carreras. */
export function HistoryPeriodFrame({ title, description, back, loading, children }: HistoryPeriodFrameProps) {
  const router = useRouter()

  return (
    <PageFrame
      title={title ?? "Historial"}
      description={description}
      size="wide"
      loading={loading}
      eyebrow={
        <Button type="button" variant="link" className="h-auto px-0" onClick={() => goBack(router, back.href)}>
          <ArrowLeft aria-hidden="true" />
          {back.label}
        </Button>
      }
    >
      {children}
    </PageFrame>
  )
}
