export type HistoryEntry = {
  id: string
  number: number
  submittedAt: string
  submittedBy: string
  coordination: { at: string; reviewerId: string; reviewer: string } | null
  approval: { at: string; approverId: string; approver: string } | null
  library: { verifiedAt: string | null; verifier: string | null; inherited: boolean } | null
  correction: { stage: string; at: string; by: string | null; justification: string | null } | null
  teacherSignature?: { at: string; by: string | null } | null
}

const LIBRARY = "biblioteca"
const WEIGHTS: Record<string, number> = { enviado: 0, coordinacion_aprobo: 1, correccion: 2, aprobado: 2, biblioteca_verifico: 3, devuelto_biblioteca: 3, docente_firmo: 4 }

function compareStrings(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0
}

type TimelineEvent = { kind: string; at: string | null; revision_id: string; revision_number: number; by: string | null; comment: string | null; previous_id: string | null }

export function reviewTimeline(history: HistoryEntry[]): TimelineEvent[] {
  const events: TimelineEvent[] = []
  const event = (item: HistoryEntry, kind: string, at: string | null, by: string | null, comment: string | null = null, previous: string | null = null): TimelineEvent => ({
    kind,
    at,
    revision_id: item.id,
    revision_number: item.number,
    by,
    comment,
    previous_id: previous,
  })
  history.forEach((item, index) => {
    events.push(event(item, "enviado", item.submittedAt, item.submittedBy, null, history[index - 1]?.id ?? null))
    if (item.library !== null && item.library.verifiedAt !== null && !item.library.inherited) events.push(event(item, "biblioteca_verifico", item.library.verifiedAt, item.library.verifier))
    const approvedHere = item.approval !== null && item.coordination !== null && item.approval.approverId === item.coordination.reviewerId
    if (item.coordination !== null && !approvedHere) events.push(event(item, "coordinacion_aprobo", item.coordination.at, item.coordination.reviewer))
    if (item.correction !== null) {
      const fromLibrary = item.correction.stage === LIBRARY
      events.push(event(item, fromLibrary ? "devuelto_biblioteca" : "correccion", item.correction.at, fromLibrary ? null : item.correction.by, fromLibrary ? null : item.correction.justification))
    }
    if (item.approval !== null) events.push(event(item, "aprobado", item.approval.at, approvedHere ? item.coordination!.reviewer : null))
    if (item.teacherSignature) events.push(event(item, "docente_firmo", item.teacherSignature.at, item.teacherSignature.by))
  })
  return events.sort(
    (left, right) =>
      compareStrings(right.at ?? "", left.at ?? "") || right.revision_number - left.revision_number || WEIGHTS[right.kind] - WEIGHTS[left.kind],
  )
}

export type SyllabusEvent = Pick<TimelineEvent, "kind" | "at" | "revision_number">

export function syllabusEvents(history: HistoryEntry[]): SyllabusEvent[] {
  return reviewTimeline(history).map(({ kind, at, revision_number }) => ({ kind, at, revision_number }))
}
