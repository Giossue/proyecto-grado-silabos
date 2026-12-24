"use client"

import { MessageSquareText } from "lucide-react"
import type { ReactNode } from "react"
import { correctionCommentPlace, type CorrectionComment } from "@silabos/shared/lib/correctionComments"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import type { ReviewDetail } from "@/api/reviews"
import { FreeTextContent } from "@/components/domain/syllabus/FreeTextContent"
import { renderFreeText, type RenderOptions } from "@/components/domain/syllabus/freeTextRender"
import { Badge } from "@/components/ui/badge"
import { formatDateDisplay } from "@/lib/dateDisplay"

const isMalla = (node: DocumentNode): boolean => node.type === "text" && (node.marks ?? []).some((mark) => mark.type === "origin")

export const reviewRenderOptions: RenderOptions = {
  node: (node, options) =>
    isMalla(node) ? (
      <span data-origin="malla" className="rounded-sm bg-muted text-(--document-text)">
        {renderFreeText({ ...node, marks: (node.marks ?? []).filter((mark) => mark.type !== "origin") }, { ...options, node: undefined })}
      </span>
    ) : undefined,
}

/** `inField`: the card sits right under its field's name, so it only names the part («Libro 1»), not the field again. */
export function CommentCard({ comment, children, inField = false }: { comment: Pick<CorrectionComment, "label" | "part" | "quote" | "text">; children?: ReactNode; inField?: boolean }) {
  const place = inField ? comment.part : correctionCommentPlace(comment)
  return (
    <div data-review-comment="" className="flex flex-col gap-1 rounded-md bg-comment px-3 py-2 text-sm text-comment-foreground ring-1 ring-comment-border">
      {place ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 font-medium">
            <MessageSquareText className="size-4 text-comment-accent" aria-hidden="true" />
            {place}
          </span>
          {children}
        </div>
      ) : null}
      {comment.quote ? <mark className="w-fit bg-comment-border/60 text-comment-foreground">{comment.quote}</mark> : null}
      {place ? (
        <p className="break-words whitespace-pre-wrap">{comment.text}</p>
      ) : (
        <div className="flex items-start gap-1.5">
          <MessageSquareText className="mt-0.5 size-4 shrink-0 text-comment-accent" aria-hidden="true" />
          <p className="min-w-0 flex-1 break-words whitespace-pre-wrap">{comment.text}</p>
          {children ? <span className="shrink-0">{children}</span> : null}
        </div>
      )}
    </div>
  )
}

export function PreviousComments({ previous }: { previous: NonNullable<ReviewDetail["previous_comments"]> }) {
  return (
    <section data-previous-comments="" aria-label="Comentarios de la versión anterior" className="flex flex-col gap-3 rounded-md bg-card p-4 text-card-foreground ring-1 ring-surface-ring">
      <header className="flex flex-col gap-0.5">
        <h2 className="font-medium">Correcciones solicitadas en la versión {previous.revision_number}</h2>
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
