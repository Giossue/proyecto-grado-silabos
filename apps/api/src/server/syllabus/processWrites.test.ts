// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest"
import golden from "../http/__fixtures__/laravel-golden.json"
import { apiRequest, fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import { fakeNotificationTransaction, notificationWorld, recipient, type NotificationWorld } from "../notifications/testing"
import type { ProcessRow } from "./processes"
import { deleteProcess, extendProcessDeadline, resumeProcess, type LockedSyllabusProcess, type ProcessWriteDeps } from "./processWrites"
import { StoredFormInvalid } from "../configuration/formTemplate"
import type { ReopenPlan, TemplateChange, TemplatePlan } from "./reopenCatchUp"
import { NO_IMPACT, type DraftImpact } from "./templateImpact"

const MISSING_RECORD = JSON.stringify({ message: "No se encontró el registro." })

const cookie = `${golden.cookieName}=${encodeURIComponent(sessionCookie(golden.sessionId))}`
const FORBIDDEN = JSON.stringify({ message: "No tiene permiso para hacer esto." })
const PROCESS = "cd000000-0000-4000-8000-000000000001"
const PERIOD = "ce000000-0000-4000-8000-000000000001"
const CONVOCATION = "cc000000-0000-4000-8000-000000000001"
const TEACHER = "a0000000-0000-4000-8000-0000000000aa"
const COORDINATOR = "a0000000-0000-4000-8000-0000000000cc"
const LIBRARIAN = "a0000000-0000-4000-8000-0000000000dd"
const SYLLABI = ["50000000-0000-4000-8000-000000000001", "50000000-0000-4000-8000-000000000002"]

let world: FakeWorld
let notices: NotificationWorld
let row: ProcessRow | null
let locked: LockedSyllabusProcess | null
let started: number
let problem: string | null
let hasDocument: boolean
let templateChange: TemplateChange | null
let otherInProgress: boolean
let plan: ReopenPlan
let templatePlan: TemplatePlan
let templateFailure: Error | null
const NO_PLAN: ReopenPlan = { subjects: [], teachers: [], restarted: [], parallels: [], counts: { to_draft: 0, restarted: 0, removed: 0 } }
const AFFECTED: DraftImpact = { affected: true, counted: true, in_progress: 6, keep: 3, lose: 2, back_to_draft: 1, questions: [{ name: "Metodología", syllabi: 2 }], options: [], careers: [{ name: "Software", in_progress: 6, keep: 3, lose: 2, back_to_draft: 1 }] }
const CHANGE: TemplateChange = { changedAt: "2026-11-23 16:10:54.932237+00", key: "2026-11-23T16:10:54.932237Z" }
let log: string[]

function deps(): ProcessWriteDeps {
  return {
    bridge: fakeDeps(world),
    find: async (id) => (row !== null && row.id === id.toLowerCase() ? row : null),
    now: () => NOW,
    nowMs: () => NOW * 1000 + 7,
    async transaction(work) {
      log.push("begin")
      try {
        const result = await fakeNotificationTransaction(notices, NOW, (notifications) =>
          work({
            notifications,
            lockProcess: async (id) => {
              log.push(`lock:process:${id}`)
              return locked
            },
            lockConvocations: async () => {
              log.push("lock:convocations")
              return [CONVOCATION]
            },
            startedSyllabi: async (convocations) => (convocations.includes(CONVOCATION) ? started : 0),
            lockSyllabi: async () => {
              log.push("lock:syllabi")
              return SYLLABI
            },
            teachersForProcess: async () => [TEACHER, golden.userId],
            coordinatorsForProcess: async () => [COORDINATOR, TEACHER],
            librarians: async () => [LIBRARIAN],
            purge: async (ids) => {
              log.push(`purge:${ids.length}`)
            },
            deleteProcess: async (id, convocations) => {
              log.push(`delete:${id}:${convocations.join(",")}`)
            },
            templateProblem: async () => problem,
            templateHasDocument: async () => hasDocument,
            lockOtherProcesses: async () => {
              log.push("lock:others")
            },
            anotherInProgress: async () => otherInProgress,
            templateChange: async (_id, reference) => {
              log.push(`template-change:${reference}`)
              return templateChange
            },
            templateImpact: async (_id, convocations, restarting = []) => {
              log.push(`template-impact:${convocations === null ? "open" : convocations.join(",")}${restarting.length > 0 ? `:sin ${restarting.join(",")}` : ""}`)
              if (templateFailure !== null) throw templateFailure
              return templatePlan
            },
            adaptToTemplate: async (id, given, change) => {
              log.push(`adapt:${id}:${change.key}:${given.summary.in_progress}`)
            },
            convocationsToReopen: async () => {
              log.push("lock:closed-convocations")
              return [CONVOCATION]
            },
            reopenPlan: async (ids, id, finalized) => {
              log.push(`plan:${ids.join(",")}:${id}:${finalized}`)
              return plan
            },
            reopen: async (id) => {
              log.push(`reopen:${id}`)
              return [CONVOCATION]
            },
            applyPlan: async (_plan, ids) => {
              log.push(`apply:${ids.join(",")}`)
            },
            generateReopened: async (ids) => {
              log.push(`generate:${ids.join(",")}`)
            },
            generateMissing: async (id) => {
              log.push(`generate-missing:${id}`)
            },
            extendDeadline: async (id, dueAt, extension) => {
              log.push(`deadline:${id}:${dueAt}:${extension}`)
            },
            teachersWithPendingWork: async () => [TEACHER],
            adoptForm: async (id) => {
              log.push(`form:${id}`)
            },
            keepWork: async (parallels) => {
              if (parallels.length > 0) log.push(`keep:${parallels.join(",")}`)
            },
            updateState: async (id, state) => {
              log.push(`state:${id}:${state}`)
            },
          }),
        )
        log.push("commit")
        return result
      } catch (error) {
        log.push("rollback")
        throw error
      }
    },
  }
}

async function send(handler: (request: Request) => Promise<Response>, path: string, method: string, body?: unknown) {
  const request = new Request(
    apiRequest(path, { cookie, method, headers: { "x-csrf-token": golden.csrfToken, ...(body === undefined ? {} : { "content-type": "application/json" }) } }),
    body === undefined ? {} : { body: JSON.stringify(body) },
  )
  const response = await handler(request)
  const text = await response.text()
  return { status: response.status, text, json: text.startsWith("{") ? (JSON.parse(text) as Record<string, unknown>) : null }
}

const destroy = (body?: unknown, id = PROCESS) => send((request) => deleteProcess(request, id, deps()), `/api/v1/admin/processes/${id}`, "DELETE", body)
const resume = (body?: unknown, id = PROCESS) => send((request) => resumeProcess(request, id, deps()), `/api/v1/admin/processes/${id}/reanudar`, "POST", body)

describe("process binding", () => {
  it("answers Laravel's model 404 for an unknown or malformed process", async () => {
    expect(await destroy(undefined, "cd000000-0000-4000-8000-00000000ffff")).toMatchObject({ status: 404, text: MISSING_RECORD })
    expect(await resume({}, "abc")).toMatchObject({ status: 404, text: MISSING_RECORD })
  })
})

beforeEach(() => {
  world = {
    sessions: new Map([[golden.sessionId, { payload: sessionPayload(loggedInAttributes()), lastActivity: NOW }]]),
    users: [makeUser()],
    assignments: [makeAssignment({ role: "administrador", careerId: null })],
  }
  notices = notificationWorld({
    users: [recipient(TEACHER), recipient(COORDINATOR), recipient(LIBRARIAN), recipient(golden.userId)],
    periods: new Map([[`convocatoria:${CONVOCATION}`, PERIOD], [`proceso_silabos:${PROCESS}`, PERIOD]]),
  })
  row = { id: PROCESS, state: "en_curso", period: "2026-2", periodId: PERIOD, periodEndsOn: "2027-03-12", startsOn: "2026-11-10", dueOn: "2026-12-10", convocationsCount: 1, extensions: 0, startedCount: 0 }
  locked = {
    id: PROCESS,
    state: "en_curso",
    periodId: PERIOD,
    period: "2026-2",
    dueAt: Date.UTC(2026, 11, 11, 4, 59, 59) / 1000,
    extensions: 0,
    periodEndsOn: "2027-03-12",
    finalized: false,
  }
  started = 0
  problem = null
  hasDocument = true
  templateChange = null
  otherInProgress = false
  plan = NO_PLAN
  templatePlan = { summary: AFFECTED, changes: [] }
  templateFailure = null
  log = []
})

const told = () => notices.notifications.map(({ userId, type, title, message }) => [userId, type, title, message]).sort(([left], [right]) => String(left).localeCompare(String(right)))

describe("DELETE /api/v1/admin/processes/{process}", () => {
  it("erases the process with all its work and tells everyone involved except the administrator", async () => {
    const response = await destroy()
    expect(response.text).toBe(JSON.stringify({ message: "Proceso de sílabos eliminado." }))
    expect(log).toEqual(["begin", `lock:process:${PROCESS}`, "lock:convocations", "lock:syllabi", "purge:2", `delete:${PROCESS}:${CONVOCATION}`, "commit"])
    expect(told()).toEqual([
      [TEACHER, "proceso.eliminado", "Proceso de sílabos", "Administración eliminó el proceso 2026-2 con todos sus sílabos."],
      [COORDINATOR, "proceso.eliminado", "Proceso de sílabos", "Administración eliminó el proceso 2026-2 con todos sus sílabos."],
      [LIBRARIAN, "proceso.eliminado", "Proceso de sílabos", "Administración eliminó el proceso 2026-2 con todos sus sílabos."],
    ])
    // No email of its own: the daily summary replaces it.
    expect(notices.mails).toEqual([])
  })

  it("needs no message and ignores one if sent", async () => {
    expect((await destroy({})).status).toBe(200)
    expect((await destroy({ mensaje: ["x"] })).status).toBe(200)
    expect(told()).toHaveLength(3)
  })

  it("is forbidden for other roles and for closed processes", async () => {
    world.assignments = [makeAssignment({ role: "coordinador", careerId: "c-1" })]
    expect((await destroy()).text).toBe(FORBIDDEN)
    world.assignments = [makeAssignment({ role: "administrador", careerId: null })]
    row = { ...(row as ProcessRow), state: "cerrado" }
    expect((await destroy()).text).toBe(FORBIDDEN)
    expect(log).toEqual([])
  })

  it("refuses to erase a process once a teacher started a syllabus", async () => {
    started = 1
    expect((await destroy()).json?.errors).toEqual({ process: ["Hay sílabos con contenido: finalice el proceso en lugar de eliminarlo."] })
    expect(log).not.toContain("purge:2")
    expect(log).toContain("rollback")
  })

  it("leaves a process closed under the lock untouched", async () => {
    locked = { ...(locked as LockedSyllabusProcess), state: "cerrado" }
    expect((await destroy()).json?.errors).toEqual({ process: ["Un proceso de sílabos cerrado no se elimina: queda como historial."] })
    expect(log).not.toContain("purge:2")
    expect(notices.notifications).toEqual([])
  })
})

describe("POST /api/v1/admin/processes/{process}/reanudar", () => {
  beforeEach(() => {
    row = { ...(row as ProcessRow), state: "pausado" }
    locked = { ...(locked as LockedSyllabusProcess), state: "pausado" }
  })

  it("reopens the process and tells teachers, coordination and the library, once per role for whoever teaches and coordinates", async () => {
    const response = await resume()
    expect(response.text).toBe(JSON.stringify({ message: "Proceso reanudado. Los envíos vuelven a admitirse." }))
    expect(log).toEqual(["begin", `lock:process:${PROCESS}`, "template-change:pause", `form:${PROCESS}`, `state:${PROCESS}:en_curso`, `generate-missing:${PROCESS}`, "commit"])
    expect(told()).toEqual([
      [TEACHER, "convocatoria.reanudada", "Proceso de sílabos", "Administración lo reanudó. Ya puede continuar con sus sílabos."],
      [TEACHER, "proceso.reanudado", "Proceso de sílabos", "Administración lo reanudó. Ya puede continuar con las revisiones."],
      [COORDINATOR, "proceso.reanudado", "Proceso de sílabos", "Administración lo reanudó. Ya puede continuar con las revisiones."],
      [LIBRARIAN, "proceso.reanudado", "Proceso de sílabos", "Administración lo reanudó. Ya puede continuar con las revisiones."],
    ])
  })

  it("validates confirmar_rehacer as a boolean when present", async () => {
    expect((await resume({ confirmar_rehacer: "quizá" })).json?.errors).toEqual({
      confirmar_rehacer: ["El campo confirmación para rehacer los sílabos debe ser verdadero o falso."],
    })
    expect(log).toEqual([])
  })

  it("is forbidden unless an administrator resumes a paused process", async () => {
    row = { ...(row as ProcessRow), state: "en_curso" }
    expect((await resume()).text).toBe(FORBIDDEN)
    row = { ...(row as ProcessRow), state: "pausado" }
    world.assignments = [makeAssignment({ role: "docente", careerId: "c-1" })]
    expect((await resume()).text).toBe(FORBIDDEN)
  })

  it("rejects under the lock when the state changed or the template is not usable", async () => {
    locked = { ...(locked as LockedSyllabusProcess), state: "en_curso" }
    expect((await resume()).json?.errors).toEqual({ process: ["El proceso no está en un estado que admita esta acción."] })
    locked = { ...(locked as LockedSyllabusProcess), state: "pausado" }
    problem = "La sección «Datos» de la plantilla está vacía."
    expect((await resume()).json?.errors).toEqual({ process: [problem] })
    expect(notices.notifications).toEqual([])
  })

  it("does not resume until the template has its document", async () => {
    hasDocument = false
    expect(await resume({ confirmar_rehacer: true })).toMatchObject({
      status: 422,
      json: { message: "Guarde primero el documento de la plantilla.", errors: { process: ["Guarde primero el documento de la plantilla."] } },
    })
    expect(log).toEqual(["begin", `lock:process:${PROCESS}`, "rollback"])
    hasDocument = true
    expect((await resume()).status).toBe(200)
  })

  it("asks to confirm when the template changed during the pause and affects syllabi, with the summary of what will happen, touching nothing", async () => {
    templateChange = CHANGE
    const response = await resume()
    expect(response.status).toBe(422)
    expect(response.text).toBe(
      JSON.stringify({
        message:
          "La plantilla cambió durante la pausa. Confirme para aplicarla a los sílabos afectados: pierden las respuestas que el formulario nuevo ya no acepta y los enviados o aprobados vuelven a borrador con su historial.",
        code: "plantilla_cambiada",
        impact: AFFECTED,
      }),
    )
    expect(log).toEqual(["begin", `lock:process:${PROCESS}`, "template-change:pause", "template-impact:open", "commit"])
    expect(notices.notifications).toEqual([])
    expect((await resume({ confirmar_rehacer: "0" })).status).toBe(422)
  })

  it("applies the template change to the affected syllabi when confirmed, then reopens the process", async () => {
    templateChange = CHANGE
    const response = await resume({ confirmar_rehacer: "1" })
    expect(response.text).toBe(JSON.stringify({ message: "Proceso reanudado. Los envíos vuelven a admitirse." }))
    expect(log).toEqual([
      "begin",
      `lock:process:${PROCESS}`,
      "template-change:pause",
      "template-impact:open",
      `adapt:${PROCESS}:${CHANGE.key}:6`,
      `form:${PROCESS}`,
      `state:${PROCESS}:en_curso`,
      `generate-missing:${PROCESS}`,
      "commit",
    ])
  })

  it("resumes without asking when the template change affects no syllabus", async () => {
    templateChange = CHANGE
    templatePlan = { summary: NO_IMPACT, changes: [] }
    const response = await resume()
    expect(response.text).toBe(JSON.stringify({ message: "Proceso reanudado. Los envíos vuelven a admitirse." }))
    expect(log).toEqual(["begin", `lock:process:${PROCESS}`, "template-change:pause", "template-impact:open", `adapt:${PROCESS}:${CHANGE.key}:0`, `form:${PROCESS}`, `state:${PROCESS}:en_curso`, `generate-missing:${PROCESS}`, "commit"])
  })

  it("stops with a server error and touches nothing when the saved form is not valid", async () => {
    templateChange = CHANGE
    templateFailure = new StoredFormInvalid()
    const response = await resume({ confirmar_rehacer: true })
    expect(response.status).toBe(500)
    expect(log).toEqual(["begin", `lock:process:${PROCESS}`, "template-change:pause", "template-impact:open", "rollback"])
    expect(notices.notifications).toEqual([])
  })
})

describe("POST /api/v1/admin/processes/{process}/deadline", () => {
  const extend = (body?: unknown) => send((request) => extendProcessDeadline(request, PROCESS, { ...deps(), now: () => Date.UTC(2026, 10, 18, 12) / 1000 }), `/api/v1/admin/processes/${PROCESS}/deadline`, "POST", body)

  it("moves the deadline to the end of the chosen day, counts the extension and tells teachers with pending work", async () => {
    const response = await extend({ due_at: "2026-12-20" })
    expect(response.text).toBe(JSON.stringify({ message: "Plazo prorrogado para todos los procesos de sílabos." }))
    expect(log).toEqual(["begin", `lock:process:${PROCESS}`, `deadline:${PROCESS}:2026-12-21T04:59:59+00:00:1`, "commit"])
    expect(told()).toEqual([[TEACHER, "proceso.plazo_extendido", "Proceso de sílabos", "El plazo de entrega se amplió hasta el 20 de diciembre de 2026."]])
    expect(notices.mails).toEqual([])
  })

  it("moves the deadline of an open process even when the template has no document", async () => {
    hasDocument = false
    expect((await extend({ due_at: "2026-12-20" })).status).toBe(200)
  })

  it("validates like ExtendProcessDeadlineRequest", async () => {
    expect((await extend({})).json?.errors).toEqual({ due_at: ["El campo fecha límite es obligatorio."] })
    expect((await extend({ due_at: "2026-12-20", stage: "inicio" })).json?.errors).toEqual({ stage: ["La prórroga solo modifica la fecha límite de entrega."] })
    expect((await extend({ due_at: "2026-12-20", confirmar_cambios: "x" })).json?.errors).toEqual({
      confirmar_cambios: ["El campo confirmación para aplicar los cambios pendientes debe ser verdadero o falso."],
    })
    expect(log).toEqual([])
  })

  it("rejects dates in the past, not after the current deadline or beyond the last class day", async () => {
    expect((await extend({ due_at: "2026-11-17" })).json?.errors).toEqual({ due_at: ["La nueva fecha ya pasó."] })
    expect((await extend({ due_at: "2026-12-10" })).json?.errors).toEqual({ due_at: ["La nueva fecha debe ser posterior a la vigente, que es el 10/12/2026."] })
    expect((await extend({ due_at: "2027-03-13" })).json?.errors).toEqual({ due_at: ["La nueva fecha no puede pasar del último día de clases (12/03/2027)."] })
    locked = { ...(locked as LockedSyllabusProcess), extensions: 9 }
    expect((await extend({ due_at: "2026-12-20" })).status).toBe(200)
  })

  describe("reopening a closed process", () => {
    beforeEach(() => {
      row = { ...(row as ProcessRow), state: "cerrado" }
      locked = { ...(locked as LockedSyllabusProcess), state: "cerrado", finalized: true }
    })

    it("reopens the process, catches up the changes and generates the missing syllabi", async () => {
      const response = await extend({ due_at: "2026-12-20" })
      expect(response.text).toBe(JSON.stringify({ message: "Plazo prorrogado y proceso reabierto." }))
      expect(log).toEqual([
        "begin",
        `lock:process:${PROCESS}`,
        "lock:others",
        "template-change:reopen",
        "lock:closed-convocations",
        `plan:${CONVOCATION}:${PROCESS}:true`,
        `reopen:${PROCESS}`,
        `deadline:${PROCESS}:2026-12-21T04:59:59+00:00:1`,
        `form:${PROCESS}`,
        `apply:${CONVOCATION}`,
        `generate:${CONVOCATION}`,
        "commit",
      ])
      expect(told()).toEqual([[TEACHER, "proceso.plazo_extendido", "Proceso de sílabos", "El plazo de entrega se amplió hasta el 20 de diciembre de 2026."]])
    })

    it("leaves every syllabus as it was when the template did not change after closing", async () => {
      templateChange = null
      templatePlan = { summary: AFFECTED, changes: [] }
      const response = await extend({ due_at: "2026-12-20", confirmar_rehacer: true, confirmar_cambios: true })
      expect(response.status).toBe(200)
      expect(log.filter((entry) => entry.startsWith("template-impact:") || entry.startsWith("adapt:"))).toEqual([])
      expect(log).toContain(`reopen:${PROCESS}`)
    })

    it("does not reopen until the template has its document", async () => {
      hasDocument = false
      expect((await extend({ due_at: "2026-12-20" })).json?.errors).toEqual({ process: ["Guarde primero el documento de la plantilla."] })
      expect(log).toEqual(["begin", `lock:process:${PROCESS}`, "lock:others", "rollback"])
    })

    it("asks to confirm a template change after closing with its summary and reports the pending changes too", async () => {
      templateChange = CHANGE
      plan = { ...NO_PLAN, counts: { to_draft: 2, restarted: 1, removed: 0 } }
      const response = await extend({ due_at: "2026-12-20" })
      expect(response.status).toBe(422)
      expect(response.text).toBe(
        JSON.stringify({
          message:
            "La plantilla cambió después de finalizar. Confirme para aplicarla a los sílabos afectados: pierden las respuestas que el formulario nuevo ya no acepta y los enviados o aprobados vuelven a borrador con su historial.",
          code: "plantilla_cambiada",
          impact: AFFECTED,
          pending_counts: { to_draft: 2, restarted: 1, removed: 0 },
        }),
      )
      expect(log).toContain(`template-impact:${CONVOCATION}`)
      expect(log).not.toContain(`reopen:${PROCESS}`)
    })

    it("asks to confirm the pending changes once the template change is confirmed", async () => {
      templateChange = CHANGE
      plan = { ...NO_PLAN, counts: { to_draft: 0, restarted: 3, removed: 1 } }
      const response = await extend({ due_at: "2026-12-20", confirmar_rehacer: true })
      expect(response.status).toBe(422)
      expect(response.text).toBe(
        JSON.stringify({
          message:
            "Hubo cambios mientras el proceso de sílabos estuvo finalizado. Confirme para aplicarlos: hay sílabos que volverán a borrador, empezarán de cero o se eliminarán sin haberse iniciado.",
          code: "cambios_pendientes",
          counts: { to_draft: 0, restarted: 3, removed: 1 },
        }),
      )
      const confirmed = await extend({ due_at: "2026-12-20", confirmar_rehacer: true, confirmar_cambios: "1" })
      expect(confirmed.status).toBe(200)
      expect(log).toContain(`adapt:${PROCESS}:${CHANGE.key}:6`)
      expect(log.indexOf(`reopen:${PROCESS}`)).toBeLessThan(log.indexOf(`adapt:${PROCESS}:${CHANGE.key}:6`))
      expect(log.indexOf(`adapt:${PROCESS}:${CHANGE.key}:6`)).toBeLessThan(log.lastIndexOf(`apply:${CONVOCATION}`))
    })

    it("keeps what each previous teacher wrote before adapting anything, and does not adapt what starts again", async () => {
      templateChange = CHANGE
      plan = { ...NO_PLAN, teachers: [{ parallelId: "p-1", previous: TEACHER }, { parallelId: "p-2", previous: TEACHER }], restarted: ["p-1"] }
      expect((await extend({ due_at: "2026-12-20", confirmar_rehacer: true, confirmar_cambios: true })).status).toBe(200)
      expect(log).toContain(`template-impact:${CONVOCATION}:sin p-1`)
      const [kept, adapted, applied] = ["keep:p-1,p-2", `adapt:${PROCESS}:${CHANGE.key}:6`, `apply:${CONVOCATION}`].map((entry) => log.indexOf(entry))
      expect(kept).toBeGreaterThan(log.indexOf(`reopen:${PROCESS}`))
      expect(kept).toBeLessThan(adapted!)
      expect(adapted).toBeLessThan(applied!)
    })

    it("reopens without asking about a template change that affects no syllabus", async () => {
      templateChange = CHANGE
      templatePlan = { summary: NO_IMPACT, changes: [] }
      const response = await extend({ due_at: "2026-12-20" })
      expect(response.text).toBe(JSON.stringify({ message: "Plazo prorrogado y proceso reabierto." }))
      expect(log).toContain(`reopen:${PROCESS}`)
      expect(log.filter((entry) => entry.startsWith("adapt:"))).toEqual([`adapt:${PROCESS}:${CHANGE.key}:0`])
      expect(log.indexOf(`adapt:${PROCESS}:${CHANGE.key}:0`)).toBeLessThan(log.indexOf(`form:${PROCESS}`))
    })

    it("stops with a server error and reopens nothing when the saved form is not valid", async () => {
      templateChange = CHANGE
      templateFailure = new StoredFormInvalid()
      const response = await extend({ due_at: "2026-12-20", confirmar_rehacer: true, confirmar_cambios: true })
      expect(response.status).toBe(500)
      expect(log).not.toContain(`reopen:${PROCESS}`)
      expect(log[log.length - 1]).toBe("rollback")
    })

    it("refuses while another process is in progress", async () => {
      otherInProgress = true
      expect((await extend({ due_at: "2026-12-20" })).json?.errors).toEqual({ process: ["Hay otro proceso de sílabos en curso; finalícelo antes de reabrir este"] })
      otherInProgress = false
      problem = "La sección «Datos» de la plantilla está vacía."
      expect((await extend({ due_at: "2026-12-20" })).json?.errors).toEqual({
        process: ["La plantilla no está lista para usarse. Complétela; «Antes de empezar» indica qué falta."],
      })
    })
  })

  it("forbids non-administrators", async () => {
    world.assignments = [makeAssignment({ role: "coordinador", careerId: "c-1" })]
    expect((await extend({ due_at: "2026-12-20" })).text).toBe(FORBIDDEN)
  })
})
