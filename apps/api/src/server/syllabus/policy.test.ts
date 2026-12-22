import { describe, expect, it } from "vitest"
import type { AppSession } from "../auth/types"
import { pendingForMe, processAvailability, ROLE_ADMINISTRATOR, ROLE_COORDINATOR, ROLE_LIBRARIAN, ROLE_TEACHER, type SyllabusFacts } from "./policy"

const CAREER = "c0000000-0000-4000-8000-000000000001"
const OTHER_CAREER = "c0000000-0000-4000-8000-000000000002"
const TODAY = "2026-12-20"

const facts = (overrides: Partial<SyllabusFacts> = {}): SyllabusFacts => ({
  id: "50000000-0000-4000-8000-000000000001",
  state: "en_revision",
  careerId: CAREER,
  convocationState: "en_curso",
  processState: "en_curso",
  dueOn: "2026-12-31",
  currentTeacher: true,
  writtenByUser: true,
  hasLibrarySubmission: true,
  ...overrides,
})

const session = (role: string | null, careerId: string | null = CAREER, active = true): AppSession =>
  ({
    user: { id: "u1", active },
    activeRole: role === null ? null : { id: "a1", userId: "u1", role, careerId, careerLabel: null },
  }) as AppSession

describe("a quién le toca actuar ahora", () => {
  it("le toca al docente del sílabo, no a otro docente de la misma carrera", () => {
    expect(pendingForMe(session(ROLE_TEACHER), facts(), "pendiente_firma_docente", TODAY)).toBe(true)
    expect(pendingForMe(session(ROLE_TEACHER), facts({ currentTeacher: false }), "pendiente_firma_docente", TODAY)).toBe(false)
    expect(pendingForMe(session(ROLE_TEACHER, OTHER_CAREER), facts(), "pendiente_firma_docente", TODAY)).toBe(false)
  })

  it("le toca al coordinador de esa carrera, no al de otra", () => {
    expect(pendingForMe(session(ROLE_COORDINATOR), facts(), "en_coordinacion", TODAY)).toBe(true)
    expect(pendingForMe(session(ROLE_COORDINATOR, OTHER_CAREER), facts(), "en_coordinacion", TODAY)).toBe(false)
  })

  it("a Biblioteca solo cuando el sílabo llegó a Biblioteca", () => {
    expect(pendingForMe(session(ROLE_LIBRARIAN, null), facts(), "en_biblioteca", TODAY)).toBe(true)
    expect(pendingForMe(session(ROLE_LIBRARIAN, null), facts({ hasLibrarySubmission: false }), "en_biblioteca", TODAY)).toBe(false)
  })

  it("cada rol solo ve lo suyo pendiente, aunque el sílabo sea el mismo", () => {
    const roles = [ROLE_TEACHER, ROLE_COORDINATOR, ROLE_LIBRARIAN]
    expect(roles.map((role) => pendingForMe(session(role), facts(), "en_coordinacion", TODAY))).toEqual([false, true, false])
    expect(roles.map((role) => pendingForMe(session(role), facts(), "en_biblioteca", TODAY))).toEqual([false, false, true])
    expect(roles.map((role) => pendingForMe(session(role), facts(), "correccion_biblioteca", TODAY))).toEqual([true, false, false])
  })

  it("al administrador no le caen encima los pendientes de los demás", () => {
    const states = ["borrador", "en_coordinacion", "en_biblioteca", "pendiente_firma_docente"]
    expect(states.map((state) => pendingForMe(session(ROLE_ADMINISTRATOR, null), facts(), state, TODAY))).toEqual([false, false, false, false])
  })

  it("un sílabo aprobado no le queda pendiente a nadie", () => {
    const roles = [ROLE_TEACHER, ROLE_COORDINATOR, ROLE_LIBRARIAN]
    expect(roles.map((role) => pendingForMe(session(role), facts({ state: "aprobado" }), "aprobado", TODAY))).toEqual([false, false, false])
  })

  it("con el proceso cerrado o en pausa no hay nada que hacer todavía", () => {
    expect(pendingForMe(session(ROLE_COORDINATOR), facts({ convocationState: "cerrado" }), "en_coordinacion", TODAY)).toBe(false)
    expect(pendingForMe(session(ROLE_COORDINATOR), facts({ processState: "pausado" }), "en_coordinacion", TODAY)).toBe(false)
  })

  it("el plazo vencido no le quita el turno al docente", () => {
    expect(pendingForMe(session(ROLE_TEACHER), facts({ dueOn: "2026-12-01" }), "correccion_coordinacion", TODAY)).toBe(true)
  })

  it("sin sesión activa, o con la cuenta desactivada, nada queda pendiente", () => {
    expect(pendingForMe(session(null, null), facts(), "en_coordinacion", TODAY)).toBe(false)
    expect(pendingForMe(session(ROLE_COORDINATOR, CAREER, false), facts(), "en_coordinacion", TODAY)).toBe(false)
  })

  it("un estado que no esperamos no le queda pendiente a nadie", () => {
    expect(pendingForMe(session(ROLE_TEACHER), facts(), "inventado", TODAY)).toBe(false)
  })
})

describe("disponibilidad del proceso", () => {
  it("distingue cerrado, en pausa y plazo vencido, en ese orden", () => {
    expect(processAvailability(facts(), TODAY)).toBe("disponible")
    expect(processAvailability(facts({ convocationState: "cerrado" }), TODAY)).toBe("cerrado")
    expect(processAvailability(facts({ processState: "pausado" }), TODAY)).toBe("en_pausa")
    expect(processAvailability(facts({ convocationState: "preparacion" }), TODAY)).toBe("en_pausa")
    expect(processAvailability(facts({ dueOn: "2026-12-01" }), TODAY)).toBe("plazo_vencido")
    expect(processAvailability(facts({ convocationState: "cerrado", processState: "pausado" }), TODAY)).toBe("cerrado")
  })

  it("a quien revisa no le corre el plazo de entrega del docente", () => {
    expect(processAvailability(facts({ dueOn: "2026-12-01" }), null)).toBe("disponible")
  })
})
