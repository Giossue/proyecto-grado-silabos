"use client"

import { useRef, type ReactNode } from "react"
import type { DashboardMetric } from "@/api/dashboard"
import type { SyllabusProcess } from "@/api/processes"
import { TableActionsMenu } from "@/components/domain/TableActionsMenu"
import { actionsFor } from "@/components/domain/syllabus/ConvocationOptionsDialog"
import type { ConvocationRow } from "@/components/domain/syllabus/convocationRows"
import { SyllabusProcessActions, type ProcessActionKey, type SyllabusProcessActionsHandle } from "@/components/domain/syllabus/SyllabusProcessActions"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useInstitutionToday } from "@/composables/useInstitutionDate"
import { formatDateDisplay } from "@/lib/dateDisplay"
import { withoutFinalPeriod } from "@/lib/utils"

const FIGURES = ["progress", "with_teacher", "in_review"]

const formatDate = (value: string): string => formatDateDisplay(value, { dateStyle: "medium" })

const daysBetween = (from: string, to: string): number => Math.round((Date.parse(`${to.slice(0, 10)}T00:00:00Z`) - Date.parse(`${from.slice(0, 10)}T00:00:00Z`)) / 86_400_000)

const DateRange = ({ from, to }: { from: string; to: string }) => (
  <>
    <time dateTime={from}>{formatDate(from)}</time> → <time dateTime={to}>{formatDate(to)}</time>
  </>
)

type CurrentProcessCardProps = {
  row: ConvocationRow & { process: SyllabusProcess }
  status: ReactNode
  metrics: DashboardMetric[]
  onChanged: (message: string) => void
}

export function CurrentProcessCard({ row, status, metrics, onChanged }: CurrentProcessCardProps) {
  const today = useInstitutionToday()
  const processActions = useRef<SyllabusProcessActionsHandle>(null)
  const { process } = row
  const finished = process.state === "cerrado"
  const total = daysBetween(process.starts_at, process.due_at) + 1
  const day = daysBetween(process.starts_at, today) + 1
  const left = daysBetween(today, process.due_at)
  const leftText = left < 0 ? "El plazo venció" : left === 0 ? "Vence hoy" : left === 1 ? "Queda 1 día" : `Quedan ${left} días`
  const actions = finished && row.ends_on < today ? [] : actionsFor(row)
  const visible = actions.filter((action) => !action.destructive)
  const inMenu = actions.filter((action) => action.destructive)
  const figures = FIGURES.flatMap((key) => metrics.filter((metric) => metric.key === key))
  const run = (key: string): void => processActions.current?.run(key as ProcessActionKey)

  return (
    <Card data-tour="metrics" role="region" aria-label={finished ? "Último proceso de sílabos" : "Proceso de sílabos en curso"} className="gap-0 py-0">
      <div className="flex flex-col gap-5 p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className="text-lg font-semibold">
              Elaboración de sílabos: <time dateTime={process.starts_at}>{formatDate(process.starts_at)}</time> →{" "}
              <span className="whitespace-nowrap">
                <time dateTime={process.due_at}>{formatDate(process.due_at)}</time>{" "}
                <span className="ml-1 inline-flex align-middle font-sans" data-process-status>{status}</span>
              </span>
            </h2>
            <p className="text-sm text-muted-foreground">
              Periodo académico: <DateRange from={row.starts_on} to={row.ends_on} />
            </p>
          </div>
          {actions.length ? (
            <div className="flex flex-wrap items-center gap-2 lg:shrink-0">
              {visible.map((action) => {
                const Icon = action.icon
                const button = (
                  <Button type="button" variant="outline" disabled={action.disabled} onClick={() => run(action.key)}>
                    <Icon data-icon="inline-start" aria-hidden="true" />
                    {action.label}
                  </Button>
                )

                return action.disabled && action.disabledReason ? (
                  <Tooltip key={action.key}>
                    <TooltipTrigger asChild>
                      <span className="inline-flex" tabIndex={0}>
                        {button}
                      </span>
                    </TooltipTrigger>
                    <TooltipContent>{withoutFinalPeriod(action.disabledReason)}</TooltipContent>
                  </Tooltip>
                ) : (
                  <span key={action.key} className="inline-flex">
                    {button}
                  </span>
                )
              })}
              {inMenu.length ? (
                <TableActionsMenu label="Más acciones del proceso">
                  {inMenu.map((action) => {
                    const Icon = action.icon

                    return (
                      <DropdownMenuItem key={action.key} variant="destructive" disabled={action.disabled} onSelect={() => run(action.key)}>
                        <Icon aria-hidden="true" />
                        <span className="flex flex-col">
                          {action.label}
                          {action.disabledReason ? <span className="text-xs text-muted-foreground">{withoutFinalPeriod(action.disabledReason)}</span> : null}
                        </span>
                      </DropdownMenuItem>
                    )
                  })}
                </TableActionsMenu>
              ) : null}
            </div>
          ) : null}
        </div>
        {finished ? null : (
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold">{leftText}</span>
            <Progress aria-label="Plazo transcurrido" className="h-2.5 bg-secondary" value={day} max={total} tone={left < 0 ? "destructive" : "default"} />
          </div>
        )}
      </div>
      {figures.length ? (
        <dl className="grid border-t sm:grid-cols-3 max-sm:divide-y sm:divide-x">
          {figures.map((metric) => (
            <div key={metric.key} className="flex flex-col gap-0.5 px-4 py-4 sm:px-5">
              <dt className="text-sm text-muted-foreground">{metric.label}</dt>
              <dd className="text-2xl leading-none font-semibold">
                {metric.value}
                {metric.suffix ? <span className="ml-1 text-base font-medium text-muted-foreground">{metric.suffix}</span> : null}
              </dd>
              <dd className="text-xs text-muted-foreground">{withoutFinalPeriod(metric.hint)}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <SyllabusProcessActions ref={processActions} menu={false} process={process} onCompleted={onChanged} />
    </Card>
  )
}

export function CurrentProcessCardSkeleton({ finished = false }: { finished?: boolean }) {
  return (
    <Card data-skeleton="current-process" aria-hidden="true" className="gap-0 py-0">
      <div className="flex flex-col gap-5 p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex flex-col gap-1">
            <div className="flex h-7 items-center gap-2">
              <Skeleton className="h-5 w-112 max-w-full" />
              <Skeleton className="h-5 w-20 rounded-full" />
            </div>
            <div className="flex h-5 items-center">
              <Skeleton className="h-3.5 w-80 max-w-full" />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {finished ? (
              <Skeleton className="h-(--control-height) w-24.5" />
            ) : (
              <>
                <Skeleton className="h-(--control-height) w-24" />
                <Skeleton className="h-(--control-height) w-40" />
                <Skeleton className="size-(--control-height-sm)" />
              </>
            )}
          </div>
        </div>
        {finished ? null : (
          <div data-skeleton="process-term" className="flex flex-col gap-1.5">
            <div className="flex h-5 items-center">
              <Skeleton className="h-3.5 w-28" />
            </div>
            <Skeleton className="h-2.5 w-full" />
          </div>
        )}
      </div>
      <div className="grid border-t sm:grid-cols-3 max-sm:divide-y sm:divide-x">
        {FIGURES.map((key) => (
          <div key={key} className="flex flex-col gap-0.5 px-4 py-4 sm:px-5">
            <div className="flex h-5 items-center">
              <Skeleton className="h-3.5 w-28" />
            </div>
            <Skeleton className="h-6 w-16" />
            <div className="flex h-4 items-center">
              <Skeleton className="h-3 w-4/5" />
            </div>
          </div>
        ))}
      </div>
    </Card>
  )
}
