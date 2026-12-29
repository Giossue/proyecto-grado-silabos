"use client"

import { CalendarClock, Lock, Pause, Play, RefreshCcw } from "lucide-react"
import { useImperativeHandle, useState, type ReactNode, type Ref } from "react"
import { ApiError } from "@/api/client"
import { transitionProcess, type SyllabusProcess } from "@/api/processes"
import type { TemplateDraftImpact } from "@/api/template"
import { TableActionsMenu } from "@/components/domain/TableActionsMenu"
import { DeadlineExtensionDialog } from "@/components/domain/syllabus/DeadlineExtensionDialog"
import { ProcessChangesDialog, type ProcessChanges } from "@/components/domain/syllabus/ProcessChangesDialog"
import { countUnapprovedSyllabi } from "@/components/domain/syllabus/unapprovedSyllabi"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu"
import { Spinner } from "@/components/ui/spinner"
import { afterDialogExit, useShownWhileClosing } from "@/lib/dialogExit"
import { impactLines } from "@/lib/processImpact"
import { toast } from "@/lib/toast"
import { withoutFinalPeriod } from "@/lib/utils"

type Transition = "pausar" | "reanudar" | "cerrar"

export type ProcessActionKey = Transition | "prorrogar" | "reabrir"

type Asked = "pausar" | "cerrar"

const QUESTIONS: Record<Asked, { title: string; description: string; label: string; icon: typeof Lock }> = {
  pausar: {
    title: "¿Pausar el proceso de sílabos?",
    description: "La edición, el envío y la revisión quedarán suspendidos hasta que lo reanude",
    label: "Pausar",
    icon: Pause,
  },
  cerrar: {
    title: "¿Finalizar el proceso de sílabos?",
    description: "Los sílabos quedarán solo para consulta. Puede reabrirlo con una nueva fecha mientras dure el periodo académico",
    label: "Finalizar",
    icon: Lock,
  },
}

type Unapproved = number | "contando" | "desconocido"

const unapprovedNotice = (unapproved: Unapproved): string | null => {
  if (unapproved === "desconocido") return "No se pudo consultar cuántos sílabos quedan sin aprobar"
  if (unapproved === "contando" || unapproved === 0) return null
  return unapproved === 1 ? "Queda 1 sílabo sin aprobar" : `Quedan ${unapproved} sílabos sin aprobar`
}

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
  const [asking, setAsking] = useState<Asked | null>(null)

  const [unapproved, setUnapproved] = useState<Unapproved>("contando")

  const ask = (key: Asked): void => {
    setAsking(key)
    if (key !== "cerrar") return
    setUnapproved("contando")
    countUnapprovedSyllabi(process.id).then(setUnapproved, () => setUnapproved("desconocido"))
  }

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

  const extended = async (message: string): Promise<void> => {
    await afterDialogExit()
    onCompleted?.(message)
  }

  const run = (key: ProcessActionKey): void => {
    if (key === "prorrogar" || key === "reabrir") setDeadlineOpen(true)
    else if (key === "pausar" || key === "cerrar") ask(key)
    else void begin(key)
  }

  const confirmAsked = (): void => {
    const chosen = asking
    setAsking(null)
    if (chosen !== null) void begin(chosen)
  }
  const shown = useShownWhileClosing(asking)
  const question = shown ? QUESTIONS[shown] : null
  const notice = shown === "cerrar" ? unapprovedNotice(unapproved) : null
  const counting = shown === "cerrar" && unapproved === "contando"
  const QuestionIcon = question?.icon ?? Lock
  useImperativeHandle(ref, () => ({ run }))

  return (
    <>
      {menu ? (
        <TableActionsMenu label={`Acciones para ${process.name}`}>
          {children}
          {process.state === "en_curso" ? (
            <DropdownMenuItem disabled={processing} onSelect={() => ask("pausar")}>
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
            {process.state === "cerrado" ? <RefreshCcw aria-hidden="true" /> : <CalendarClock aria-hidden="true" />}
            <span className="flex flex-col">
              {process.state === "cerrado" ? "Reabrir" : "Prorrogar plazo"}
              {process.extension_block_reason ? <span className="text-xs text-muted-foreground">{withoutFinalPeriod(process.extension_block_reason)}</span> : null}
            </span>
          </DropdownMenuItem>
          {process.state !== "cerrado" ? <DropdownMenuSeparator /> : null}
          {process.state === "en_curso" || process.state === "pausado" ? (
            <DropdownMenuItem variant="destructive" disabled={processing} onSelect={() => ask("cerrar")}>
              <Lock aria-hidden="true" />
              Finalizar
            </DropdownMenuItem>
          ) : null}
        </TableActionsMenu>
      ) : null}

      <AlertDialog open={asking !== null} onOpenChange={(open) => (open ? undefined : setAsking(null))}>
        <AlertDialogContent data-process-ending={asking ?? undefined}>
          <AlertDialogHeader>
            <AlertDialogTitle>{question?.title}</AlertDialogTitle>
            <AlertDialogDescription>{notice ? `${notice}. ` : null}{question?.description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction variant={shown === "pausar" ? "default" : "destructive"} disabled={counting} onClick={confirmAsked}>
              {counting ? <Spinner data-icon="inline-start" /> : <QuestionIcon data-icon="inline-start" aria-hidden="true" />}
              {question?.label}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <ProcessChangesDialog changes={changes} confirmLabel="Reanudar" icon={Play} processing={processing} onConfirm={() => void begin("reanudar", true)} onCancel={() => setChanges(null)} />
      <DeadlineExtensionDialog open={deadlineOpen} onOpenChange={setDeadlineOpen} process={process} display="menu" onSaved={(message) => void extended(message)} />
    </>
  )
}
