"use client"

import { ArrowLeft } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import type { ReactNode } from "react"
import { CardArrow } from "@/components/domain/CardArrow"
import { ClientFilterBar } from "@/components/domain/ClientFilterBar"
import { EmptyState } from "@/components/domain/EmptyState"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { LoadingSkeleton } from "@/components/domain/LoadingSkeleton"
import { PageFrame } from "@/components/domain/PageFrame"
import { Button } from "@/components/ui/button"
import { Card, CardHeader } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { useClientFilter } from "@/composables/useClientFilter"
import { goBack } from "@/lib/goBack"
import { activateRow, cardTitleClass, clickableCardClass, highlightCardClass } from "@/lib/rowActivation"

export type HistoryPeriod = { id: string; code: string; syllabi_count: number }

const NO_PERIODS: HistoryPeriod[] = []

const searchable = (period: HistoryPeriod): string[] => [period.code]

const countText = (count: number): string => (count === 1 ? "1 sílabo" : `${count} sílabos`)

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
          <LoadingSkeleton variant="cards" rows={3} />
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <ClientFilterBar filter={filter} inputId="history-periods-search" label="Buscar período" placeholder="Buscar período" />
          {filter.items.length === 0 ? (
            <EmptyState title={filter.active ? "Ningún período coincide con la búsqueda" : "No hay sílabos de períodos anteriores"} />
          ) : (
            <ul data-tour="history-periods" aria-label="Períodos anteriores" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {filter.items.map((period) => (
                <li key={period.id}>
                  <Card className={`${clickableCardClass} ${highlightCardClass} h-full`} onClick={(event) => activateRow(event.nativeEvent, () => router.push(address(period)))}>
                    <CardHeader>
                      <h2 data-slot="card-title" className="font-heading leading-snug font-medium">
                        <Link href={address(period)} className={`${cardTitleClass} rounded-xs outline-hidden focus-ring`}>
                          {period.code}
                        </Link>
                      </h2>
                      <p className="flex items-center gap-2 text-sm text-muted-foreground">
                        {countText(period.syllabi_count)}
                        <CardArrow />
                      </p>
                    </CardHeader>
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

/** Los sílabos de un período, con el enlace que vuelve a las tarjetas. */
export function HistoryPeriodFrame({ path, code, loading, children }: { path: string; code: string | null; loading: boolean; children: ReactNode }) {
  const router = useRouter()

  return (
    <PageFrame
      title={code === null ? "Historial" : `Período ${code}`}
      size="wide"
      loading={loading}
      eyebrow={
        <Button type="button" variant="link" className="h-auto px-0" onClick={() => goBack(router, path)}>
          <ArrowLeft aria-hidden="true" />
          Volver a los períodos
        </Button>
      }
    >
      {children}
    </PageFrame>
  )
}
