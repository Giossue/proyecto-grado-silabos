import { MessageSquareWarning } from "lucide-react"
import { correctionCommentPlace, correctionCommentsText, type CorrectionComment } from "@silabos/shared/lib/correctionComments"
import type { SyllabusDetail } from "@/api/syllabi"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { formatDateDisplay } from "@/lib/dateDisplay"
import { libraryCommentLines } from "@/lib/reviewComment"

type ReviewComment = NonNullable<SyllabusDetail["review_comments"]>[number]

const STAGE_NAME: Record<ReviewComment["stage"], string> = { biblioteca: "Biblioteca", coordinacion: "Coordinación" }

export function ReviewCommentNotice({ comments, onGo }: { comments: ReviewComment[]; onGo?: (comment: CorrectionComment) => void }) {
  const latest = comments[0]!
  const anchored = latest.field_comments ?? []
  const lines = latest.stage === "biblioteca" ? libraryCommentLines(latest.comment) : []
  const note = anchored.length === 0 || latest.comment !== correctionCommentsText(anchored) ? latest.comment : null

  return (
    <Alert className="review-comment bg-notice text-notice-foreground ring-notice-border [&>svg]:text-warning-soft-foreground">
      <MessageSquareWarning aria-hidden="true" />
      <AlertTitle>{STAGE_NAME[latest.stage]} pidió correcciones</AlertTitle>
      <AlertDescription className="flex flex-col gap-1 text-notice-foreground/80">
        {lines.length ? (
          <ul className="list-disc break-words pl-5 text-foreground">
            {lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        ) : note !== null ? (
          <p className="break-words whitespace-pre-wrap text-foreground">{note}</p>
        ) : null}
        {anchored.length ? (
          <ul className="flex flex-col items-start gap-1 text-foreground">
            {anchored.map((comment, index) => (
              <li key={index}>
                {onGo ? (
                  <Button type="button" variant="link" className="h-auto p-0 text-left whitespace-normal text-current" onClick={() => onGo(comment)}>
                    {correctionCommentPlace(comment)}: {comment.text}
                  </Button>
                ) : (
                  `${correctionCommentPlace(comment)}: ${comment.text}`
                )}
              </li>
            ))}
          </ul>
        ) : null}
        <p className="text-xs">
          {latest.commented_by} · {formatDateDisplay(latest.commented_at)}
        </p>
      </AlertDescription>
    </Alert>
  )
}
