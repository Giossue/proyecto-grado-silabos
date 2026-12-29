import { forgetReviewDrafts, hasReviewDrafts } from "@/lib/reviewDraft"
import { forgetUnsavedAnswers, hasUnsavedAnswers } from "@/lib/unsavedAnswers"

export const lostOnLogout = (userId: string): string | null => {
  const answers = hasUnsavedAnswers(userId)
  const comments = hasReviewDrafts(userId)
  if (!answers && !comments) return null
  const lost = [...(answers ? ["respuestas de un sílabo que no se pudieron guardar"] : []), ...(comments ? ["comentarios de una revisión sin enviar"] : [])]
  return `Hay ${lost.join(" y ")}. Si cierra sesión en este equipo, ${comments ? "los" : "las"} perderá`
}

export const forgetUnsentWork = (userId: string): void => {
  forgetUnsavedAnswers(userId)
  forgetReviewDrafts(userId)
}
