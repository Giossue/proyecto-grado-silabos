import { MessageSquareText } from "lucide-react"
import { correctionCommentPlace, correctionCommentsText, type CorrectionComment } from "@silabos/shared/lib/correctionComments"
import type { SyllabusDetail } from "@/api/syllabi"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { formatDateDisplay } from "@/lib/dateDisplay"
import { CommentCard } from "@/components/domain/syllabus/CorrectionComments"
import { libraryCommentLines } from "@/lib/reviewComment"

type ReviewComment = NonNullable<SyllabusDetail["review_comments"]>[number]

const STAGE_NAME: Record<ReviewComment["stage"], string> = { biblioteca: "Biblioteca", coordinacion: "Coordinación" }

export function ReviewCommentNotice({ comments, onGo }: { comments: ReviewComment[]; onGo?: (comment: CorrectionComment) => void }) {
  const latest = comments[0]!
  const anchored = latest.field_comments ?? []
  const lines = latest.stage === "biblioteca" && anchored.length === 0 ? libraryCommentLines(latest.comment) : []
  const note = anchored.length === 0 || latest.comment !== correctionCommentsText(anchored) ? latest.comment : null

  const place = (line: string): [string, string] => {
    const cut = line.indexOf(": ")
    return cut > 0 ? [line.slice(0, cut), line.slice(cut + 2)] : ["", line]
  }
  const item = (label: string, text: string) => (
    <>
      {label ? <span className="font-medium">{label}: </span> : null}
      <span>{text}</span>
    </>
  )

  const meta = (
    <span className="text-xs font-normal text-accent-foreground/80">
      <span className="font-semibold">{latest.commented_by}</span> · {formatDateDisplay(latest.commented_at)}
    </span>
  )

  // In the teacher's form every comment already sits on its field: the notice only says who asked and leads to the first one.
  if (onGo && anchored.length > 0) {
    return (
      <div role="status" className="review-comment flex flex-col gap-1 text-muted-foreground">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span>
            {STAGE_NAME[latest.stage]} solicitó correcciones · {latest.commented_by} · {formatDateDisplay(latest.commented_at)}
          </span>
          <Button type="button" variant="link" className="h-auto p-0 font-normal" onClick={() => onGo(anchored[0]!)}>
            Ir a la primera
          </Button>
        </p>
        {note !== null ? <CommentCard comment={{ label: "Comentario general", part: null, quote: null, text: note }} /> : null}
      </div>
    )
  }

  return (
    <Alert className="gap-y-2 review-comment border-primary/20 bg-accent px-4 py-3 text-sm text-accent-foreground dark:border-primary/40 dark:bg-primary/20 [&>svg]:size-4 [&>svg]:text-primary">
      <MessageSquareText aria-hidden="true" />
      <AlertTitle className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <span className="font-semibold">{STAGE_NAME[latest.stage]} solicitó correcciones</span>
        {meta}
      </AlertTitle>
      <AlertDescription className="flex flex-col gap-2">
        {lines.length ? (
          <ul className="flex flex-col divide-y break-words">
            {lines.map((line) => (
              <li key={line} className="py-1.5 first:pt-0 last:pb-0">
                {item(...place(line))}
              </li>
            ))}
          </ul>
        ) : note !== null ? (
          <p className="break-words whitespace-pre-wrap">{note}</p>
        ) : null}
        {anchored.length ? (
          <ul className="flex flex-col divide-y">
            {anchored.map((comment, index) => (
              <li key={index} className="py-1.5 first:pt-0 last:pb-0">
                {onGo ? (
                  <Button type="button" variant="link" className="h-auto p-0 text-left font-normal whitespace-normal" onClick={() => onGo(comment)}>
                    {item(correctionCommentPlace(comment), comment.text)}
                  </Button>
                ) : (
                  item(correctionCommentPlace(comment), comment.text)
                )}
              </li>
            ))}
          </ul>
        ) : null}
      </AlertDescription>
    </Alert>
  )
}
