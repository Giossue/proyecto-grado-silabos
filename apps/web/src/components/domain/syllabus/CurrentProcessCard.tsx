"use client"

import { Clock } from "lucide-react"
import { useRef, type ReactNode } from "react"
import type { SyllabusProcess } from "@/api/processes"
import type { DialogAction } from "@/components/domain/DialogActions"
import { TableActionsMenu } from "@/components/domain/TableActionsMenu"
import { actionsFor } from "@/components/domain/syllabus/ConvocationOptionsDialog"
import type { ConvocationRow } from "@/components/domain/syllabus/convocationRows"
import { SyllabusProcessActions, type ProcessActionKey, type SyllabusProcessActionsHandle } from "@/components/domain/syllabus/SyllabusProcessActions"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { Skeleton } from "@/components/ui/skeleton"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useInstitutionToday } from "@/composables/useInstitutionDate"
import { formatDateDisplay } from "@/lib/dateDisplay"
import { cn, withoutFinalPeriod } from "@/lib/utils"

const formatDate = (value: string): string => formatDateDisplay(value, { dateStyle: "medium" })

const daysBetween = (from: string, to: string): number => Math.round((Date.parse(`${to.slice(0, 10)}T00:00:00Z`) - Date.parse(`${from.slice(0, 10)}T00:00:00Z`)) / 86_400_000)

const DateRange = ({ from, to }: { from: string; to: string }) => (
  <span className="whitespace-nowrap">
    <time dateTime={from}>{formatDate(from)}</time> – <time dateTime={to}>{formatDate(to)}</time>
  </span>
)

type CurrentProcessCardProps = {
  row: ConvocationRow & { process: SyllabusProcess }
  status: ReactNode
  onChanged: (message: string) => void
}

export function CurrentProcessCard({ row, status, onChanged }: CurrentProcessCardProps) {
  const today = useInstitutionToday()
  const processActions = useRef<SyllabusProcessActionsHandle>(null)
  const { process } = row
  const finished = process.state === "cerrado"
  const left = daysBetween(today, process.due_at)
  const leftText = left < 0 ? "El plazo venció" : left === 0 ? "Vence hoy" : left === 1 ? "Queda 1 día" : `Quedan ${left} días`
  const actions = finished && row.ends_on < today ? [] : actionsFor(row)
  const run = (key: string): void => processActions.current?.run(key as ProcessActionKey)

  return (
    <Card data-tour="metrics" role="region" aria-label={finished ? "Último proceso de sílabos" : "Proceso de sílabos en curso"} className="gap-4 p-4 sm:p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="text-lg font-semibold">Elaboración de sílabos</h2>
            <span className="inline-flex" data-process-status>
              {status}
            </span>
          </div>
          <p className="text-muted-foreground">
            Plazo de elaboración: <DateRange from={process.starts_at} to={process.due_at} />
          </p>
          <p className="text-muted-foreground">
            Periodo académico: <DateRange from={row.starts_on} to={row.ends_on} />
          </p>
          {finished ? null : <TimeLeft text={leftText} overdue={left < 0} className="mt-1 sm:hidden" />}
        </div>
        <div className="flex shrink-0 items-center gap-4">
          {finished ? null : <TimeLeft text={leftText} overdue={left < 0} className="max-sm:hidden" />}
          {actions.length === 1 ? (
            <OnlyAction action={actions[0]!} onRun={run} />
          ) : actions.length ? (
            <TableActionsMenu label="Acciones del proceso">
              {actions.map((action) => {
                const Icon = action.icon

                return (
                  <DropdownMenuItem key={action.key} variant={action.destructive ? "destructive" : "default"} disabled={action.disabled} onSelect={() => run(action.key)}>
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
      </div>
      <SyllabusProcessActions ref={processActions} menu={false} process={process} onCompleted={onChanged} />
    </Card>
  )
}

function OnlyAction({ action, onRun }: { action: DialogAction; onRun: (key: string) => void }) {
  const Icon = action.icon
  const button = (
    <Button type="button" variant="outline" disabled={action.disabled} onClick={() => onRun(action.key)}>
      <Icon data-icon="inline-start" aria-hidden="true" />
      {action.label}
    </Button>
  )
  if (!action.disabled || !action.disabledReason) return button
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex" tabIndex={0}>
          {button}
        </span>
      </TooltipTrigger>
      <TooltipContent>{withoutFinalPeriod(action.disabledReason)}</TooltipContent>
    </Tooltip>
  )
}

function TimeLeft({ text, overdue, className }: { text: string; overdue: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-semibold whitespace-nowrap", overdue && "text-destructive-text", className)}>
      <Clock className="size-4.5 shrink-0" aria-hidden="true" />
      {text}
    </span>
  )
}

export function CurrentProcessCardSkeleton({ finished = false }: { finished?: boolean }) {
  return (
    <Card data-skeleton="current-process" aria-hidden="true" className="gap-4 p-4 sm:p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex h-7 items-center gap-3">
            <Skeleton className="h-5 w-56 max-w-full" />
            <Skeleton className="h-5 w-20 rounded-full" />
          </div>
          <div className="flex h-6 items-center">
            <Skeleton className="h-4 w-88 max-w-full" />
          </div>
          <div className="flex h-6 items-center">
            <Skeleton className="h-4 w-80 max-w-full" />
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-4">
          {finished ? null : <Skeleton data-skeleton="process-term" className="h-5 w-32 max-sm:hidden" />}
          <Skeleton className={finished ? "h-(--control-height) w-24.5" : "size-(--control-height-sm)"} />
        </div>
      </div>
    </Card>
  )
}
