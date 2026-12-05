"use client"

import { MessageSquarePlus, MessageSquareText, Trash2 } from "lucide-react"
import { useRef, useState, type MouseEvent, type ReactNode } from "react"
import { correctionCommentPlace, type CorrectionComment } from "@silabos/shared/lib/correctionComments"
import { correctionCommentFormSchema } from "@silabos/shared/schemas/syllabus"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import type { ReviewDetail } from "@/api/reviews"
import { FreeTextContent } from "@/components/domain/syllabus/FreeTextContent"
import { renderFreeText, type RenderOptions } from "@/components/domain/syllabus/freeTextRender"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Textarea } from "@/components/ui/textarea"
import { errorMessages, useSchemaForm } from "@/lib/forms"
import { anchorAt, ORIGIN_NOTICES, type CommentAnchor } from "@/lib/reviewComments"
import { formatDateDisplay } from "@/lib/dateDisplay"

export type DraftComment = CorrectionComment

const isMalla = (node: DocumentNode): boolean => node.type === "text" && (node.marks ?? []).some((mark) => mark.type === "origin")

export const reviewRenderOptions: RenderOptions = {
  node: (node, options) =>
    isMalla(node) ? (
      <span data-origin="malla" className="rounded-sm bg-muted text-(--document-text)">
        {renderFreeText({ ...node, marks: (node.marks ?? []).filter((mark) => mark.type !== "origin") }, { ...options, node: undefined })}
      </span>
    ) : undefined,
}

type Spot = { anchor: CommentAnchor; top: number; left: number }

export function CommentableDocument({ children, onAdd }: { children: ReactNode; onAdd: (comment: DraftComment) => void }) {
  const root = useRef<HTMLDivElement | null>(null)
  const [spot, setSpot] = useState<Spot | null>(null)
  const [writing, setWriting] = useState<CommentAnchor | null>(null)
  const form = useSchemaForm(correctionCommentFormSchema, { defaultValues: { text: "" } })
  const text = String(form.watch("text") ?? "")
  const errors = errorMessages(form.formState.errors.text) ?? []

  const point = (event: MouseEvent<HTMLDivElement>): void => {
    if ((event.target as Element).closest?.("[data-comment-ui]")) return
    const anchor = anchorAt(event.target as Node, window.getSelection())
    const box = root.current?.getBoundingClientRect()
    if (anchor === null || !box) {
      setSpot(null)
      return
    }
    const selection = window.getSelection()
    const range = selection && selection.rangeCount > 0 && !selection.isCollapsed ? selection.getRangeAt(0) : null
    const rect = range && typeof range.getBoundingClientRect === "function" ? range.getBoundingClientRect() : anchor.element.getBoundingClientRect()
    setSpot({ anchor, top: Math.max(0, rect.bottom - box.top + 6), left: Math.min(Math.max(0, rect.left - box.left), Math.max(0, box.width - 288)) })
  }

  const startWriting = (): void => {
    if (!spot) return
    form.reset({ text: "" })
    setWriting(spot.anchor)
    setSpot(null)
  }

  const save = (values: { text?: string }): void => {
    if (!writing) return
    onAdd({ section_key: writing.section_key, field_key: writing.field_key, label: writing.label, part: writing.part, quote: writing.quote, text: String(values.text ?? "").trim() })
    setWriting(null)
  }

  return (
    <div ref={root} className="relative min-w-0" onMouseUp={point}>
      {children}
      {spot ? (
        <div
          data-comment-ui=""
          className="absolute z-10 flex max-w-72 items-center gap-2 rounded-md bg-popover p-1.5 text-sm text-popover-foreground shadow-md ring-1 ring-border"
          style={{ top: spot.top, left: spot.left }}
        >
          {spot.anchor.origin === "docente" ? (
            <Button type="button" size="sm" onClick={startWriting}>
              <MessageSquarePlus data-icon="inline-start" aria-hidden="true" />
              Comentar
            </Button>
          ) : (
            <p role="status" className="px-1.5 py-1">
              {ORIGIN_NOTICES[spot.anchor.origin]}
            </p>
          )}
        </div>
      ) : null}
      <Dialog open={writing !== null} onOpenChange={(open) => (open ? undefined : setWriting(null))}>
        <DialogContent data-comment-ui="">
          <DialogHeader>
            <DialogTitle>Comentar</DialogTitle>
            <DialogDescription>{writing ? correctionCommentPlace(writing) : ""}</DialogDescription>
          </DialogHeader>
          <form id="comment-form" className="flex flex-col gap-4" noValidate onSubmit={form.handleSubmit(save)}>
            {writing?.quote ? (
              <blockquote className="border-l-2 pl-3 text-sm">
                <mark className="bg-warning/20 text-foreground">{writing.quote}</mark>
              </blockquote>
            ) : null}
            <Field data-invalid={errors.length > 0}>
              <FieldLabel htmlFor="comment-text" required>
                Comentario
              </FieldLabel>
              <Textarea id="comment-text" value={text} rows={3} aria-required="true" placeholder="Ej. Use un verbo que se pueda medir" onChange={(event) => form.setValue("text", event.target.value)} />
              <FieldError errors={errors} />
            </Field>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">
                  Cancelar
                </Button>
              </DialogClose>
              <Button type="submit">
                <MessageSquarePlus data-icon="inline-start" aria-hidden="true" />
                Guardar comentario
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export function CommentCard({ comment, children }: { comment: Pick<CorrectionComment, "label" | "part" | "quote" | "text">; children?: ReactNode }) {
  return (
    <div data-review-comment="" className="flex flex-col gap-1 rounded-md bg-notice px-3 py-2 text-sm text-notice-foreground ring-1 ring-notice-border">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 font-medium">
          <MessageSquareText className="size-3.5" aria-hidden="true" />
          {correctionCommentPlace(comment)}
        </span>
        {children}
      </div>
      {comment.quote ? <mark className="w-fit bg-warning/20 text-foreground">{comment.quote}</mark> : null}
      <p className="break-words whitespace-pre-wrap text-foreground">{comment.text}</p>
    </div>
  )
}

export function DraftNotes({ comments, onRemove }: { comments: Array<{ comment: DraftComment; index: number }>; onRemove?: (index: number) => void }) {
  if (comments.length === 0) return null
  return (
    <div data-comment-ui="" className="mt-2 flex flex-col gap-2 font-sans">
      {comments.map(({ comment, index }) => (
        <CommentCard key={index} comment={comment}>
          {onRemove ? (
            <Button type="button" variant="ghost" size="sm" onClick={() => onRemove(index)}>
              <Trash2 data-icon="inline-start" aria-hidden="true" />
              Quitar
            </Button>
          ) : null}
        </CommentCard>
      ))}
    </div>
  )
}

export function PreviousComments({ previous }: { previous: NonNullable<ReviewDetail["previous_comments"]> }) {
  return (
    <section data-previous-comments="" aria-label="Comentarios de la versión anterior" className="flex flex-col gap-3 rounded-md bg-card p-4 text-card-foreground ring-1 ring-surface-ring">
      <header className="flex flex-col gap-0.5">
        <h2 className="font-medium">Lo que se pidió en la versión {previous.revision_number}</h2>
        <p className="text-xs text-muted-foreground">
          {previous.commented_by} · {formatDateDisplay(previous.commented_at)}
        </p>
      </header>
      {previous.note ? <p className="break-words whitespace-pre-wrap text-sm">{previous.note}</p> : null}
      <ol className="flex flex-col gap-4">
        {previous.comments.map((comment, index) => (
          <li key={index} className="flex flex-col gap-2">
            <CommentCard comment={comment}>
              <Badge variant={comment.changed ? "success" : "neutral"}>{comment.changed ? "Cambiado" : "Sin cambios"}</Badge>
            </CommentCard>
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium text-muted-foreground">Antes</span>
              <FreeTextContent value={comment.before} emptyText="Sin completar" />
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium text-muted-foreground">Ahora</span>
              <FreeTextContent value={comment.after} emptyText="Sin completar" />
            </div>
          </li>
        ))}
      </ol>
    </section>
  )
}
