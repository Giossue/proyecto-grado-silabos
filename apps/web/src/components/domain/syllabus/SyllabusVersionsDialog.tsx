"use client"

import { useQuery } from "@tanstack/react-query"
import { ArrowLeft, History, RotateCcw } from "lucide-react"
import { useState, type ReactNode } from "react"
import type { SyllabusVersion, SyllabusVersionAnswer, SyllabusVersionDetail, VersionReason } from "@/api/syllabi"
import { EmptyState } from "@/components/domain/EmptyState"
import { LoadErrorState } from "@/components/domain/LoadErrorState"
import { FreeTextContent } from "@/components/domain/syllabus/FreeTextContent"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { formatDateDisplay } from "@/lib/dateDisplay"
import { useShownWhileClosing } from "@/lib/dialogExit"
import { queryErrorMessage } from "@/lib/queryClient"
import { keptVersionQuery, syllabusVersionQuery, syllabusVersionsQuery } from "@/queries/teacher"

const REASONS: Record<VersionReason, string> = {
  avance: "Avance guardado",
  envio: "Enviado a revisión",
  respuesta_borrada: "Antes de borrar una respuesta",
  copia_paralelo: "Antes de copiar otro paralelo",
  recuperacion: "Antes de recuperar otra versión",
  cambio_plantilla: "Antes del cambio de la plantilla",
  cambio_docente: "Al dejar el paralelo",
}

const ALL = "todo"
const LOAD_ERROR = "No se pudo cargar el contenido"

/** «Al dejar el paralelo · 20 dic 2026». */
export const versionDetail = ({ reason, saved_at }: SyllabusVersion): string => `${REASONS[reason]} · ${formatDateDisplay(saved_at, { dateStyle: "medium" })}`

type Section = SyllabusVersionDetail["sections"][number]
type Owner = { id: string; parallel: string; period: string }

const recoverable = ({ question, same }: SyllabusVersionAnswer): boolean => question !== null && !same

const different = (sections: Section[]): Section[] =>
  sections.flatMap((section) => {
    const answers = section.answers.filter((answer) => !answer.same)
    return answers.length > 0 ? [{ ...section, answers }] : []
  })

const originOf = (version: SyllabusVersion, owner: Owner): string =>
  [REASONS[version.reason], ...(version.parallel === owner.parallel ? [] : [`Paralelo ${version.parallel}`]), ...(version.period === owner.period ? [] : [version.period])].join(" · ")

const LOADING = (
  <div className="flex flex-col gap-3" aria-hidden="true">
    <Skeleton className="h-14 w-full" />
    <Skeleton className="h-14 w-full" />
    <Skeleton className="h-14 w-full" />
  </div>
)

function VersionWindow({ title, description, children, footer }: { title: string; description: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <DialogContent className="flex max-h-(--overlay-max-height) flex-col overflow-hidden sm:max-w-3xl">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <ScrollArea className="min-h-0 flex-1">{children}</ScrollArea>
      <DialogFooter className="shrink-0">
        {footer ?? (
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Cerrar
            </Button>
          </DialogClose>
        )}
      </DialogFooter>
    </DialogContent>
  )
}

type VersionAnswersProps = { sections: Section[]; note?: boolean; restore?: (answer: SyllabusVersionAnswer) => ReactNode }

function VersionAnswers({ sections, note = false, restore }: VersionAnswersProps) {
  return (
    <div className="flex min-w-0 flex-col gap-6">
      {sections.map((section) => (
        <section key={section.answers[0]?.key} className="flex min-w-0 flex-col gap-3">
          <h3 className="font-heading font-medium">{section.title}</h3>
          <ul className="flex min-w-0 flex-col divide-y rounded-md border">
            {section.answers.map((answer) => (
              <li key={answer.key} className="flex min-w-0 flex-col gap-2 p-3" data-version-answer={answer.key}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="min-w-0 flex-1 font-medium">{answer.label}</p>
                  {restore?.(answer)}
                  {note && answer.question === null ? <span className="text-sm text-muted-foreground">Solo para consultar</span> : null}
                </div>
                <div className="min-w-0 overflow-x-auto">
                  <FreeTextContent value={answer.document} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

export function VersionRow({ title, detail, onOpen }: { title: string; detail: string; onOpen: () => void }) {
  return (
    <Button type="button" variant="ghost" className="h-auto w-full justify-start gap-3 rounded-none px-3 py-2.5 text-left font-normal whitespace-normal" onClick={onOpen}>
      <History className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-medium">{title}</span>
        <span className="text-xs text-muted-foreground">{detail}</span>
      </span>
    </Button>
  )
}

type SyllabusVersionsDialogProps = {
  syllabus: Owner
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Sin él (proceso en pausa o plazo vencido) solo se consultan. Responde si se recuperó. */
  onRestore?: (versionId: string, question: string | null) => Promise<boolean>
}

/** Lo que el docente tenía escrito antes: elige una versión y recupera una respuesta o todas. */
export function SyllabusVersionsDialog({ syllabus, open, onOpenChange, onRestore }: SyllabusVersionsDialogProps) {
  const [chosen, setChosen] = useState<SyllabusVersion | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const list = useQuery({ ...syllabusVersionsQuery(syllabus.id), enabled: open, staleTime: 0, gcTime: 0 })
  const detail = useQuery({ ...syllabusVersionQuery(syllabus.id, chosen?.id ?? ""), enabled: open && chosen !== null, staleTime: 0, gcTime: 0 })
  const versions = list.data?.versions
  const version = chosen === null ? undefined : detail.data?.version
  const sections = version ? different(version.sections) : []
  const answers = sections.flatMap((section) => section.answers)

  const changeOpen = (value: boolean): void => {
    onOpenChange(value)
    if (!value) setChosen(null)
  }

  const restore = async (question: string | null): Promise<void> => {
    if (!onRestore || !chosen || busy !== null) return
    setBusy(question ?? ALL)
    const done = await onRestore(chosen.id, question)
    setBusy(null)
    if (done && question !== null) {
      await detail.refetch()
      return
    }
    onOpenChange(false)
    setChosen(null)
  }

  if (chosen === null) {
    const error = queryErrorMessage(list, LOAD_ERROR)
    return (
      <Dialog open={open} onOpenChange={changeOpen}>
        <VersionWindow title="Versiones anteriores" description="Copias de lo que tenía escrito en este sílabo">
          {error ? (
            <LoadErrorState message={error} onRetry={() => void list.refetch()} />
          ) : versions === undefined ? (
            LOADING
          ) : versions.length === 0 ? (
            <EmptyState bare title="No hay versiones anteriores" description="Se guardan mientras escribe y antes de cada cambio que reemplaza su contenido" />
          ) : (
            <ul className="flex flex-col divide-y rounded-md border">
              {versions.map((item) => (
                <li key={item.id}>
                  <VersionRow title={formatDateDisplay(item.saved_at)} detail={originOf(item, syllabus)} onOpen={() => setChosen(item)} />
                </li>
              ))}
            </ul>
          )}
        </VersionWindow>
      </Dialog>
    )
  }

  const error = queryErrorMessage(detail, LOAD_ERROR)
  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <VersionWindow
        title={`Versión del ${formatDateDisplay(chosen.saved_at)}`}
        description={onRestore ? "Respuestas distintas a las actuales. Lo que escribió después en las demás se conserva" : "Respuestas distintas a las actuales"}
        footer={
          <>
            <Button type="button" variant="outline" disabled={busy !== null} onClick={() => setChosen(null)}>
              <ArrowLeft data-icon="inline-start" aria-hidden="true" />
              Volver a la lista
            </Button>
            {onRestore && answers.some(recoverable) ? (
              <Button type="button" disabled={busy !== null} onClick={() => void restore(null)}>
                {busy === ALL ? <Spinner data-icon="inline-start" /> : <RotateCcw data-icon="inline-start" aria-hidden="true" />}
                Recuperar todo
              </Button>
            ) : null}
          </>
        }
      >
        {error ? (
          <LoadErrorState message={error} onRetry={() => void detail.refetch()} />
        ) : version === undefined ? (
          LOADING
        ) : answers.length === 0 ? (
          <EmptyState bare title="No hay diferencias con el contenido actual" />
        ) : (
          <VersionAnswers
            sections={sections}
            note
            restore={
              onRestore
                ? (answer) =>
                    recoverable(answer) ? (
                      <Button type="button" size="sm" variant="outline" disabled={busy !== null} aria-label={`Recuperar ${answer.label}`} onClick={() => void restore(answer.question)}>
                        {busy === answer.question ? <Spinner data-icon="inline-start" /> : <RotateCcw data-icon="inline-start" aria-hidden="true" />}
                        Recuperar
                      </Button>
                    ) : null
                : undefined
            }
          />
        )}
      </VersionWindow>
    </Dialog>
  )
}

/** Lo que escribió en un paralelo que ya no está a su cargo. */
export function KeptVersionDialog({ version, onClose }: { version: SyllabusVersion | null; onClose: () => void }) {
  const shown = useShownWhileClosing(version)
  const detail = useQuery({ ...keptVersionQuery(shown?.id ?? ""), enabled: version !== null })
  const error = queryErrorMessage(detail, LOAD_ERROR)

  return (
    <Dialog
      open={version !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <VersionWindow title={shown ? `${shown.subject}, paralelo ${shown.parallel}` : ""} description="Lo que escribió mientras el paralelo estuvo a su cargo">
        {error ? <LoadErrorState message={error} onRetry={() => void detail.refetch()} /> : detail.data ? <VersionAnswers sections={detail.data.version.sections} /> : LOADING}
      </VersionWindow>
    </Dialog>
  )
}
