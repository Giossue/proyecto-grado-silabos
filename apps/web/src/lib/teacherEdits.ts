import { TEACHER_EDITS, TEACHER_FILLS, teacherChoiceOf, teacherEditsAllowed, teacherFillsAllowed, teacherFillsMarked, withinResponse, withTeacherChoice } from "@silabos/shared/lib/responseKinds"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

const unmarked = (document: DocumentNode): DocumentNode => {
  const copy = { ...document }
  delete copy.attrs
  return copy
}

export const withoutDocumentMarks = (document: DocumentNode): DocumentNode => (document.attrs === undefined ? document : unmarked(document))

export const keepDocumentMarks = (next: DocumentNode, current: DocumentNode | null | undefined, template: DocumentNode): DocumentNode => {
  const rest = unmarked(next)
  const choice = teacherChoiceOf(current)
  if (teacherEditsAllowed(current)) return withTeacherChoice(withinResponse(rest) ? rest : { ...rest, attrs: { [TEACHER_EDITS]: true } }, choice)
  return withTeacherChoice(teacherFillsMarked(current) && teacherFillsAllowed(template, rest) ? { ...rest, attrs: { [TEACHER_FILLS]: true } } : rest, choice)
}
