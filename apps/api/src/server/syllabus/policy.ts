import { visibleStatusResponsible, type ProcessAvailability } from "@silabos/shared/lib/syllabusVisibleStatus"
import type { AppSession } from "../auth/types"

export const ROLE_TEACHER = "docente"
export const ROLE_COORDINATOR = "coordinador"
export const ROLE_LIBRARIAN = "bibliotecario"
export const ROLE_ADMINISTRATOR = "administrador"
export const EDITABLE_STATES = ["borrador", "correccion_solicitada"]
export const CONVOCATION_OPEN = "en_curso"
export const PROCESS_OPEN = "en_curso"
export const PROCESS_PAUSED = "pausado"

export type Reviewer = { id: string } | null

export type SyllabusFacts = {
  id: string
  state: string
  careerId: string
  convocationState: string
  processState: string
  dueOn: string
  currentTeacher: boolean
  writtenByUser: boolean
  hasLibrarySubmission: boolean
  started?: boolean
}

export function editableState(state: string, started: boolean): boolean {
  return EDITABLE_STATES.includes(state) || (state === "sin_iniciar" && started)
}

export function hasRole(session: AppSession, role: string): boolean {
  return session.user.active && session.activeRole?.role === role
}

function isReviewer(session: AppSession, facts: SyllabusFacts): boolean {
  const role = session.activeRole
  if (role === null) return false
  if (role.role === ROLE_COORDINATOR) return role.careerId === facts.careerId
  if (role.role === ROLE_LIBRARIAN) return facts.hasLibrarySubmission
  return false
}

export function mayView(session: AppSession, facts: SyllabusFacts): boolean {
  const role = session.activeRole
  if (!session.user.active || role === null) return false
  if (isReviewer(session, facts)) return true
  if (role.role !== ROLE_TEACHER || role.careerId !== facts.careerId) return false
  return facts.currentTeacher || facts.writtenByUser
}

/** El borrador en curso: Biblioteca solo lo ve mientras el sílabo está enviado o aprobado. */
export function mayViewCurrent(session: AppSession, facts: SyllabusFacts): boolean {
  if (hasRole(session, ROLE_LIBRARIAN) && facts.state !== "en_revision" && facts.state !== "aprobado") return false
  return mayView(session, facts)
}

export function isCurrentTeacher(session: AppSession, facts: SyllabusFacts): boolean {
  const role = session.activeRole
  return session.user.active && role?.role === ROLE_TEACHER && role.careerId === facts.careerId && facts.currentTeacher
}

export function deadlinePassed(facts: Pick<SyllabusFacts, "dueOn">, today: string): boolean {
  return today > facts.dueOn
}

function canTeacherEdit(session: AppSession, facts: SyllabusFacts, today: string, enforceDeadline: boolean): boolean {
  if (!isCurrentTeacher(session, facts)) return false
  return isRunning(facts) && (!enforceDeadline || !deadlinePassed(facts, today))
}

export function mayEdit(session: AppSession, facts: SyllabusFacts, today: string): boolean {
  return canTeacherEdit(session, facts, today, true) && editableState(facts.state, facts.started === true)
}

export function mayStart(session: AppSession, facts: SyllabusFacts, today: string): boolean {
  return canTeacherEdit(session, facts, today, true) && facts.state === "sin_iniciar"
}

export function isRunning(facts: Pick<SyllabusFacts, "convocationState" | "processState">): boolean {
  return facts.convocationState === CONVOCATION_OPEN && facts.processState === PROCESS_OPEN
}

export function mayReview(session: AppSession, facts: SyllabusFacts): boolean {
  return session.user.active && session.activeRole !== null && isReviewer(session, facts)
}

const DECISIONS_CLOSED = "El proceso de sílabos está cerrado: la revisión queda solo para consulta y no admite decisiones."

export function convocationAllowsDecisions(state: string): boolean {
  return state === CONVOCATION_OPEN
}

export function decisionBlock(facts: Pick<SyllabusFacts, "convocationState" | "processState">): string | null {
  if (!convocationAllowsDecisions(facts.convocationState)) return DECISIONS_CLOSED
  if (facts.processState === PROCESS_PAUSED) return "Administración pausó el proceso de sílabos: las revisiones se retoman cuando se reanude."
  return null
}

export const CORRECTION_AFTER_DEADLINE = "El plazo de entrega venció. Para pedir una corrección, Administración debe prorrogarlo."

export function correctionBlock(facts: Pick<SyllabusFacts, "convocationState" | "processState" | "dueOn">, today: string): string | null {
  return decisionBlock(facts) ?? (deadlinePassed(facts, today) ? CORRECTION_AFTER_DEADLINE : null)
}

/**
 * Disponibilidad del proceso: no cambia el estado del sílabo, solo lo que se puede hacer.
 * Sigue el mismo orden que las razones por las que el sílabo deja de ser editable.
 */
export function processAvailability(facts: Pick<SyllabusFacts, "convocationState" | "processState" | "dueOn">, today: string | null): ProcessAvailability {
  if (facts.convocationState === "cerrado") return "cerrado"
  if (!isRunning(facts)) return "en_pausa"
  // El plazo es del docente: a quien revisa no le corre.
  if (today !== null && deadlinePassed(facts, today)) return "plazo_vencido"
  return "disponible"
}

/**
 * Si al que mira le toca actuar ahora: no basta su rol, también tiene que ser suyo el sílabo
 * (su carrera, su asignación) y el proceso tiene que admitir trabajo.
 */
export function pendingForMe(session: AppSession, facts: SyllabusFacts, visibleStatus: string, today: string | null): boolean {
  const responsible = visibleStatusResponsible(visibleStatus)
  if (responsible === null) return false
  const availability = processAvailability(facts, today)
  if (availability === "cerrado" || availability === "en_pausa") return false
  if (responsible === "docente") return isCurrentTeacher(session, facts)
  if (responsible === "coordinacion") return hasRole(session, ROLE_COORDINATOR) && session.activeRole?.careerId === facts.careerId
  return hasRole(session, ROLE_LIBRARIAN) && facts.hasLibrarySubmission
}
