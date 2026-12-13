"use client"

import { CalendarClock, Lock, Pause, Play, Trash2 } from "lucide-react"
import { useImperativeHandle, useState, type ReactNode, type Ref } from "react"
import { ApiError } from "@/api/client"
import { deleteProcess, transitionProcess, type SyllabusProcess } from "@/api/processes"
import type { TemplateDraftImpact } from "@/api/template"
import { TableActionsMenu } from "@/components/domain/TableActionsMenu"
import { DeadlineExtensionDialog } from "@/components/domain/syllabus/DeadlineExtensionDialog"
import { ProcessChangesDialog, type ProcessChanges } from "@/components/domain/syllabus/ProcessChangesDialog"
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import { afterDialogExit } from "@/lib/dialogExit"
import { impactLines } from "@/lib/processImpact"
import { toast } from "@/lib/toast"
import { withoutFinalPeriod } from "@/lib/utils"

type Transition = "pausar" | "reanudar" | "cerrar"

export type ProcessActionKey = Transition | "prorrogar" | "eliminar"

export type SyllabusProcessActionsHandle = { run: (key: ProcessActionKey) => void }

type SyllabusProcessActionsProps = {
  process: SyllabusProcess
  menu?: boolean
  onCompleted?: (message: string) => void
  children?: ReactNode
  ref?: Ref<SyllabusProcessActionsHandle>
}

const templateChanges = (cause: unknown): ProcessChanges | null => {
  if (!(cause instanceof ApiError) || cause.payload.code !== "plantilla_cambiada") return null
  const impact = cause.payload.impact as TemplateDraftImpact | undefined
  return { message: cause.message, lines: impact ? impactLines(impact) : [] }
}

export function SyllabusProcessActions({ process, menu = true, onCompleted, children, ref }: SyllabusProcessActionsProps) {
  const [processing, setProcessing] = useState(false)
  const [deadlineOpen, setDeadlineOpen] = useState(false)
  const [changes, setChanges] = useState<ProcessChanges | null>(null)

  const begin = async (transition: Transition, confirmed = false): Promise<void> => {
    if (processing) return
    setProcessing(true)
    try {
      const response = await transitionProcess(process.id, transition, ...(confirmed ? [{ confirmar_rehacer: true }] : []))
      setChanges(null)
      onCompleted?.(response.message)
    } catch (cause) {
      const asked = transition === "reanudar" && !confirmed ? templateChanges(cause) : null
      if (asked) setChanges(asked)
      else toast.error(cause instanceof ApiError ? cause.message : "No se pudo cambiar el estado del proceso")
    } finally {
      setProcessing(false)
    }
  }

  const remove = async (): Promise<void> => {
    if (processing) return
    setProcessing(true)
    try {
      const response = await deleteProcess(process.id)
      onCompleted?.(response.message)
    } catch (cause) {
      toast.error(cause instanceof ApiError ? (cause.errors.process?.[0] ?? cause.message) : "No se pudo eliminar el proceso de sílabos")
    } finally {
      setProcessing(false)
    }
  }

  const extended = async (message: string): Promise<void> => {
    await afterDialogExit()
    onCompleted?.(message)
  }

  const run = (key: ProcessActionKey): void => {
    if (key === "prorrogar") setDeadlineOpen(true)
    else if (key === "eliminar") void remove()
    else void begin(key)
  }
  useImperativeHandle(ref, () => ({ run }))

  return (
    <>
      {menu ? (
        <TableActionsMenu label={`Acciones para ${process.name}`}>
          {children}
          {process.state === "abierto" ? (
            <DropdownMenuItem disabled={processing} onSelect={() => void begin("pausar")}>
              <Pause aria-hidden="true" />
              Pausar
            </DropdownMenuItem>
          ) : null}
          {process.state === "pausado" ? (
            <DropdownMenuItem disabled={processing} onSelect={() => void begin("reanudar")}>
              <Play aria-hidden="true" />
              Reanudar
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem disabled={Boolean(process.extension_block_reason)} onSelect={() => setDeadlineOpen(true)}>
            <CalendarClock aria-hidden="true" />
            <span className="flex flex-col">
              Prorrogar plazo
              {process.extension_block_reason ? <span className="text-xs text-muted-foreground">{withoutFinalPeriod(process.extension_block_reason)}</span> : null}
            </span>
          </DropdownMenuItem>
          {process.state !== "cerrado" ? <DropdownMenuSeparator /> : null}
          {process.state === "abierto" || process.state === "pausado" ? (
            <DropdownMenuItem variant="destructive" disabled={processing} onSelect={() => void begin("cerrar")}>
              <Lock aria-hidden="true" />
              Finalizar
            </DropdownMenuItem>
          ) : null}
          {process.deletable && process.state !== "cerrado" ? (
            <DropdownMenuItem variant="destructive" disabled={processing} onSelect={() => void remove()}>
              <Trash2 aria-hidden="true" />
              Eliminar
            </DropdownMenuItem>
          ) : null}
        </TableActionsMenu>
      ) : null}

      <ProcessChangesDialog changes={changes} confirmLabel="Reanudar" icon={Play} processing={processing} onConfirm={() => void begin("reanudar", true)} onCancel={() => setChanges(null)} />
      <DeadlineExtensionDialog open={deadlineOpen} onOpenChange={setDeadlineOpen} process={process} display="menu" onSaved={(message) => void extended(message)} />
    </>
  )
}
