// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest"
import golden from "../http/__fixtures__/laravel-golden.json"
import { apiRequest, fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import { fakeNotificationTransaction, notificationWorld, recipient, type NotificationWorld } from "../notifications/testing"
import { SignatureRejected } from "../signatures/cmsVerifier"
import type { SignatureRow } from "../signatures/signDecision"
import type { ReviewRevision } from "../syllabus/reviewDetails"
import type { DetailSyllabus } from "../syllabus/syllabusDetail"
import { commentLibraryReview, verifyLibraryReview, type LibraryDecisionDeps } from "./reviewDecisions"

const MISSING_RECORD = JSON.stringify({ message: "No se encontró el registro." })

const cookie = `${golden.cookieName}=${encodeURIComponent(sessionCookie(golden.sessionId))}`
const FORBIDDEN = '{"message":"No tiene permiso para hacer esto."}'
const CAREER = "c0000000-0000-4000-8000-000000000001"
const SYLLABUS = "01a2094b-56da-719b-a847-c1c9a1aa0584"
const REVISION = "70000000-0000-4000-8000-000000000001"
const SUBMISSION = "e0000000-0000-4000-8000-000000000001"
const APPROVAL = "a2000000-0000-4000-8000-000000000001"
const TEACHER = "a1000000-0000-4000-8000-000000000001"
const FINGERPRINT = "cd".repeat(32)
const STATEMENT = `silabos-ueb|silabo:${SYLLABUS}|accion:aprobacion_biblioteca|huella:${FINGERPRINT}`
const PAUSED = "Administración pausó el proceso de sílabos: las revisiones se retoman cuando se reanude."
const CLOSED = "El proceso de sílabos está cerrado: la revisión queda solo para consulta y no admite decisiones."

const LATE = "El plazo de entrega venció. Para pedir una corrección, Administración debe prorrogarlo."

const books = (...titulos: string[]) => ({
  type: "doc",
  content: [{ type: "documentBlock", attrs: { kind: "bibliografia", props: [], value: { libros: titulos.map((titulo) => ({ autor: "Autor", titulo })) } } }],
})
const DRAWN_TABLE = { type: "doc", content: [{ type: "table", content: [] }] }
const SNAPSHOT = {
  sections: [
    {
      key: "bibliografia",
      title: "Bibliografía",
      fields: [
        { key: "bibliografia", label: "Básica", value: DRAWN_TABLE, document: books("Álgebra lineal", "Cálculo") },
        { key: "bibliografia_complementaria", label: "Complementaria", value: DRAWN_TABLE, document: books("Ejercicios") },
      ],
    },
  ],
}

let snapshot: unknown
let world: FakeWorld
let notices: NotificationWorld
let syllabus: DetailSyllabus
let revision: ReviewRevision | null
let lockedBlock: string | null
let lockedDueOn: string | null
let locked: { id: string; state: string; version: number; convocationId: string; parallelId: string } | null
let submission: { id: string; verified: boolean } | null
let latest: string | null
let stage: string | null
let lockedRevision: { id: string; number: number; correctionRequested: boolean } | null
let signedRoles: string[]
let log: string[]
let stored: SignatureRow[]
let approval: string | null
let artifacts: { revisionId: string; key: string; requestedBy: string }[]

function deps(): LibraryDecisionDeps {
  return {
    bridge: fakeDeps(world),
    store: {
      revision: async (id) => (revision !== null && revision.id === id ? revision : null),
      syllabus: async () => syllabus,
      userName: async () => "Rosa Elena Yánez Campos",
      snapshot: async () => snapshot,
    },
    settings: () => ({ trustedBundle: null, production: false, now: () => NOW, requireHolderMatch: true }),
    verify: async (content, cms) => {
      if (cms !== "firma-valida") throw new SignatureRejected("La firma no corresponde a la declaración.")
      log.push(`verify:${content}`)
      return { holder: "ROSA ELENA YÁNEZ CAMPOS", serial: "0A", issuer: "C=EC, CN=AUTORIDAD", validTo: NOW + 1000 }
    },
    now: () => NOW,
    today: () => "2026-11-30",
    async transaction(work) {
      log.push("begin")
      const staged = { stored: [] as SignatureRow[] }
      const result = await fakeNotificationTransaction(notices, NOW, (notifications) =>
        work({
          notifications,
          teachersFor: async () => [TEACHER],
          approvalId: async () => approval,
          markApproved: async (id, version) => void log.push(`syllabus:${id}:aprobado:${version}`),
          exports: {
            existingArtifact: async () => null,
            lockSyllabus: async (id) => id === SYLLABUS,
            lockRevision: async (id) => (id === REVISION ? { syllabusId: SYLLABUS, number: 2 } : null),
            approved: async () => approval !== null,
            insertArtifact: async (row) => void artifacts.push(row),
            dispatchExport: () => void log.push("dispatch"),
          },
          lockedDecisionBlock: async () => {
            log.push("lock:process+convocation")
            return lockedBlock
          },
          dueOn: async () => lockedDueOn,
          lockSyllabus: async (id) => {
            log.push(`lock:syllabus:${id}`)
            return locked
          },
          lockSubmission: async (id) => {
            log.push(`lock:submission:${id}`)
            return submission
          },
          latestRevisionId: async () => latest,
          revisionStage: async () => stage,
          markVerified: async (id, actor, now, on) => void log.push(`verified:${id}:${actor}:${now}:${on}`),
          lockRevision: async (id) => {
            log.push(`lock:revision:${id}`)
            return lockedRevision
          },
          requestCorrection: async (id, justification, requested, actor, now, comments) => {
            log.push(`correction:${id}:${requested}:${actor}:${now}:${justification}`)
            if (comments && comments.length > 0) log.push(`comments:${JSON.stringify(comments)}`)
          },
          markCorrectionRequested: async (id, version, now) => void log.push(`syllabus:${id}:correccion_solicitada:${version}:${now}`),
          signed: async (_id, role) => signedRoles.includes(role),
          insertSignature: async (row) => {
            staged.stored.push(row)
            return "f0000000-0000-4000-8000-000000000001"
          },
        }),
      )
      stored.push(...staged.stored)
      log.push("commit")
      return result
    },
  }
}

async function post(handler: typeof verifyLibraryReview, suffix: string, body: unknown, id = REVISION) {
  const request = new Request(
    apiRequest(`/api/v1/library/reviews/${id}/${suffix}`, { cookie, method: "POST", headers: { "x-csrf-token": golden.csrfToken, "content-type": "application/json" } }),
    { body: JSON.stringify(body) },
  )
  const response = await handler(request, id, deps())
  const text = await response.text()
  return { status: response.status, text, json: text.startsWith("{") ? (JSON.parse(text) as Record<string, unknown>) : null }
}

const VERIFIED_ON = "2026-11-30"
const withDate = (body: unknown): unknown => (typeof body === "object" && body !== null && !Array.isArray(body) && !("fecha_verificacion" in body) ? { fecha_verificacion: VERIFIED_ON, ...body } : body)
const verify = (body: unknown, id?: string) => post(verifyLibraryReview, "verify", withDate(body), id)
const comment = (body: unknown, id?: string) => post(commentLibraryReview, "comments", body, id)

beforeEach(() => {
  snapshot = { sections: [] }
  world = {
    sessions: new Map([[golden.sessionId, { id: golden.sessionId, userId: golden.userId, payload: sessionPayload(loggedInAttributes()), lastActivity: NOW }]]),
    users: [makeUser()],
    assignments: [makeAssignment({ role: "bibliotecario", careerId: null, careerLabel: null })],
  }
  notices = notificationWorld({ users: [recipient(TEACHER)], subjects: new Map([[SYLLABUS, "Biología"]]) })
  syllabus = {
    id: SYLLABUS,
    state: "en_revision",
    visibleStatus: "en_revision",
    careerId: CAREER,
    convocationState: "en_curso",
    processState: "en_curso",
    dueOn: "2026-12-01",
    currentTeacher: false,
    writtenByUser: false,
    hasLibrarySubmission: true,
    subjectId: "a0000000-0000-4000-8000-000000000001",
    convocationId: "b0000000-0000-4000-8000-000000000001",
    subject: "Biología",
    code: "C2",
    parallel: "A",
    career: "Software",
    period: "2026-2",
    periodStartsOn: "2026-09-01",
    periodEndsOn: "2027-02-26",
    startedAt: null,
    savedAt: null,
    version: 8,
    context: [],
  }
  revision = { id: REVISION, syllabusId: SYLLABUS, number: 2, submittedAt: NOW - 100, submittedBy: "Ana", fingerprint: FINGERPRINT }
  lockedBlock = null
  lockedDueOn = "2026-12-01"
  locked = { id: SYLLABUS, state: "en_revision", version: 8, convocationId: syllabus.convocationId, parallelId: "p" }
  submission = { id: SUBMISSION, verified: false }
  latest = REVISION
  stage = "biblioteca"
  lockedRevision = { id: REVISION, number: 2, correctionRequested: false }
  signedRoles = []
  log = []
  stored = []
  approval = APPROVAL
  artifacts = []
})

describe("POST library/reviews/{r}/verify", () => {
  it("pide la fecha de verificación dentro del periodo y no guarda nada sin ella", async () => {
    const signed = { signature: { statement: STATEMENT, cms: "firma-valida" } }
    const outside = "La fecha de verificación debe estar dentro del periodo: del 01/09/2026 al 26/02/2027."
    const missing = "Elija la fecha de verificación en el calendario."
    for (const [fecha_verificacion, text] of [[undefined, missing], ["", missing], ["2026-02-30", missing], ["2026-08-31", outside], ["2027-02-27", outside]] as const) {
      expect((await post(verifyLibraryReview, "verify", { ...signed, fecha_verificacion })).json).toEqual({ message: text, errors: { fecha_verificacion: [text] } })
    }
    expect(log.some((entry) => entry.startsWith("verified:"))).toBe(false)
    expect(await post(verifyLibraryReview, "verify", { ...signed, fecha_verificacion: "2026-09-01" })).toMatchObject({ status: 201 })
    expect(log.some((entry) => entry.endsWith(":2026-09-01"))).toBe(true)
  })

  it("signs the bibliography after coordination and leaves the syllabus for the teacher's final signature", async () => {
    revision = { ...revision!, finalTeacherSignature: true }
    expect(await verify({ signature: { statement: STATEMENT, cms: "firma-valida" } })).toMatchObject({ status: 201, json: { message: "Bibliografía firmada. Queda pendiente la firma del docente." } })
    expect(log).toEqual([
      "begin",
      "lock:process+convocation",
      `lock:syllabus:${SYLLABUS}`,
      `lock:submission:${REVISION}`,
      `verify:${STATEMENT}`,
      `verified:${SUBMISSION}:${golden.userId}:${NOW}:${VERIFIED_ON}`,
      "commit",
    ])
    expect(stored.map((row) => [row.role, row.holder, row.revisionId])).toEqual([["biblioteca", "ROSA ELENA YÁNEZ CAMPOS", REVISION]])
    expect(notices.notifications.map((row) => [row.userId, row.key])).toEqual([[TEACHER, `flujo:silabo.pendiente_firma:${REVISION}`]])
    expect(artifacts).toEqual([])
  })

  it("finishes a syllabus the teacher signed when sending: approves it and asks for its PDF", async () => {
    expect(await verify({ signature: { statement: STATEMENT, cms: "firma-valida" } })).toMatchObject({ status: 201, json: { message: "Sílabo firmado y aprobado." } })
    expect(log).toEqual([
      "begin",
      "lock:process+convocation",
      `lock:syllabus:${SYLLABUS}`,
      `lock:submission:${REVISION}`,
      `verify:${STATEMENT}`,
      `verified:${SUBMISSION}:${golden.userId}:${NOW}:${VERIFIED_ON}`,
      `syllabus:${SYLLABUS}:aprobado:9`,
      "dispatch",
      "commit",
    ])
    expect(artifacts).toEqual([expect.objectContaining({ revisionId: REVISION, key: APPROVAL, requestedBy: golden.userId })])
    expect(notices.notifications).toEqual([])
  })

  it("only lets an active librarian decide, before reading the signature", async () => {
    world.assignments = [makeAssignment({ role: "coordinador", careerId: CAREER })]
    expect((await verify({})).text).toBe(FORBIDDEN)
    world.assignments = [makeAssignment({ role: "bibliotecario", careerId: null, careerLabel: null })]
    expect((await verify({ signature: "texto" })).json).toMatchObject({ errors: { signature: ["El campo firma electrónica debe ser una lista."] } })
    expect((await verify({ signature: { cms: "x" } })).json).toEqual({ message: "La firma no es válida.", errors: { signature: ["La firma no es válida."] } })
    syllabus = { ...syllabus, convocationState: "cerrado" }
    expect(await verify({ signature: { statement: STATEMENT, cms: "firma-valida" } })).toMatchObject({ status: 403, json: { message: CLOSED } })
    syllabus = { ...syllabus, convocationState: "en_curso", hasLibrarySubmission: false }
    expect((await verify({})).text).toBe(FORBIDDEN)
    expect(log).toEqual([])
  })

  it("does nothing more when the library already verified the revision", async () => {
    submission = { id: SUBMISSION, verified: true }
    expect((await verify({})).status).toBe(201)
    expect((await verify({ fecha_verificacion: "2020-01-01" })).status).toBe(201)
    expect(log.some((entry) => entry.startsWith("verified:"))).toBe(false)
  })

  it("refuses revisions that no longer wait for the library and decisions blocked under the lock", async () => {
    stage = "coordinacion"
    expect((await verify({})).json).toEqual({ message: "Este sílabo ya no está pendiente de revisión por Biblioteca.", errors: { revision: ["Este sílabo ya no está pendiente de revisión por Biblioteca."] } })
    stage = "biblioteca"
    latest = "70000000-0000-4000-8000-000000000002"
    expect((await verify({})).json).toMatchObject({ errors: { revision: ["Este sílabo ya no está pendiente de revisión por Biblioteca."] } })
    latest = REVISION
    lockedBlock = PAUSED
    expect((await verify({})).json).toEqual({ message: PAUSED, errors: { revision: [PAUSED] } })
    lockedBlock = null
    expect((await verify({})).json).toEqual({ message: "Firme con su firma electrónica.", errors: { signature: ["Firme con su firma electrónica."] } })
  })

  it("answers Laravel's model 404 for unknown revisions", async () => {
    revision = null
    expect(await verify({})).toMatchObject({ status: 404, text: MISSING_RECORD })
  })
})

describe("POST library/reviews/{r}/comments", () => {
  it("returns the syllabus to the teacher with the chosen reasons", async () => {
    const response = await comment({ reasons: ["codigo_incorrecto", "otro"], other: "  Falta la 3.ª edición de Pressman. " })
    expect(response).toMatchObject({ status: 201, json: { message: "Corrección solicitada." } })
    expect(log).toEqual([
      "begin",
      "lock:process+convocation",
      `lock:syllabus:${SYLLABUS}`,
      `lock:revision:${REVISION}`,
      `correction:${REVISION}:biblioteca:${golden.userId}:${NOW}:El código del libro es incorrecto; Falta la 3.ª edición de Pressman.`,
      `syllabus:${SYLLABUS}:correccion_solicitada:9:${NOW}`,
      "commit",
    ])
    expect(notices.notifications.map((row) => [row.userId, row.key])).toEqual([[TEACHER, `flujo:silabo.correccion_solicitada:${REVISION}`]])
  })

  it("names each book the librarian points out, with its own reasons", async () => {
    snapshot = SNAPSHOT
    const response = await comment({
      books: [
        { field: "bibliografia", index: 1, reasons: ["isbn_incorrecto", "otro"], other: "Falta la editorial" },
        { field: "bibliografia_complementaria", index: 0, reasons: ["libro_no_disponible"] },
      ],
    })
    expect(response).toMatchObject({ status: 201 })
    expect(log).toContain(
      `correction:${REVISION}:biblioteca:${golden.userId}:${NOW}:Básica › Libro 2: El ISBN es incorrecto y falta la editorial\nComplementaria › Libro 1: El libro no está disponible en biblioteca`,
    )
    const stored = JSON.parse(log.find((entry) => entry.startsWith("comments:"))!.slice("comments:".length))
    expect(stored).toEqual([
      { section_key: "bibliografia", field_key: "bibliografia", label: "Básica", part: "Libro 2", quote: null, text: "El ISBN es incorrecto y falta la editorial" },
      { section_key: "bibliografia", field_key: "bibliografia_complementaria", label: "Complementaria", part: "Libro 1", quote: null, text: "El libro no está disponible en biblioteca" },
    ])
  })

  it("with books in the bibliography, asks for a book and takes no general reasons", async () => {
    snapshot = SNAPSHOT
    expect((await comment({ reasons: ["isbn_incorrecto"] })).json).toEqual({ message: "Elija al menos un libro.", errors: { books: ["Elija al menos un libro."] } })
    expect((await comment({ reasons: ["otro"], other: "Revise todo", books: [{ field: "bibliografia", index: 0, reasons: ["isbn_incorrecto"] }] })).json).toEqual({
      message: "Marque los motivos en el libro que corresponde.",
      errors: { reasons: ["Marque los motivos en el libro que corresponde."] },
    })
    expect(log).toEqual([])
  })

  it("refuses a book that is not in the bibliography it reviews", async () => {
    snapshot = SNAPSHOT
    expect((await comment({ books: [{ field: "bibliografia", index: 2, reasons: ["isbn_incorrecto"] }] })).json).toEqual({
      message: "El libro elegido no está en la bibliografía.",
      errors: { "books.0": ["El libro elegido no está en la bibliografía."] },
    })
    expect(log).toEqual([])
  })

  it("validates the reasons with the Laravel messages", async () => {
    expect((await comment({})).json).toEqual({ message: "Elija al menos un libro o un motivo.", errors: { reasons: ["Elija al menos un libro o un motivo."] } })
    expect((await comment({ reasons: [] })).json).toEqual({ message: "Elija al menos un libro o un motivo.", errors: { reasons: ["Elija al menos un libro o un motivo."] } })
    expect((await comment({ reasons: ["otro"] })).json).toEqual({ message: "Escriba el otro motivo.", errors: { other: ["Escriba el otro motivo."] } })
    expect((await comment({ reasons: ["otro"], other: "abc" })).json).toEqual({
      message: "Escriba el otro motivo con al menos 5 caracteres.",
      errors: { other: ["Escriba el otro motivo con al menos 5 caracteres."] },
    })
    expect((await comment({ reasons: ["nada", "isbn_incorrecto", "isbn_incorrecto"] })).json).toEqual({
      message: "El motivo elegido no es válido. (y 2 errores más)",
      errors: { "reasons.0": ["El motivo elegido no es válido."], "reasons.1": ["El campo motivo tiene un valor duplicado."], "reasons.2": ["El campo motivo tiene un valor duplicado."] },
    })
    expect(log).toEqual([])
  })

  it("explains why a closed or paused convocation cannot be returned and who may not decide", async () => {
    syllabus = { ...syllabus, convocationState: "cerrado" }
    expect(await comment({ reasons: ["codigo_incorrecto"] })).toMatchObject({ status: 403, json: { message: CLOSED } })
    syllabus = { ...syllabus, convocationState: "en_curso", hasLibrarySubmission: false }
    expect((await comment({ reasons: ["codigo_incorrecto"] })).text).toBe(FORBIDDEN)
    syllabus = { ...syllabus, hasLibrarySubmission: true }
    lockedBlock = PAUSED
    expect((await comment({ reasons: ["codigo_incorrecto"] })).json).toEqual({ message: PAUSED, errors: { revision: [PAUSED] } })
  })

  it("does not take a correction once the deadline passed, also when it passes while deciding, and still lets it sign", async () => {
    syllabus = { ...syllabus, dueOn: "2026-11-29" }
    expect(await comment({})).toMatchObject({ status: 403, json: { message: LATE } })
    syllabus = { ...syllabus, dueOn: "2026-12-01" }
    lockedDueOn = "2026-11-29"
    expect((await comment({ reasons: ["codigo_incorrecto"] })).json).toEqual({ message: LATE, errors: { revision: [LATE] } })
    expect(log.some((entry) => entry.startsWith("correction:"))).toBe(false)
    syllabus = { ...syllabus, dueOn: "2026-11-29" }
    expect((await verify({ signature: { statement: STATEMENT, cms: "firma-valida" } })).status).toBe(201)
  })

  it("refuses a revision that already left the library or already has a correction", async () => {
    stage = "coordinacion"
    expect((await comment({ reasons: ["codigo_incorrecto"] })).json).toMatchObject({ errors: { revision: ["La revisión está a cargo de otro revisor en esta etapa."] } })
    stage = "biblioteca"
    lockedRevision = { id: REVISION, number: 2, correctionRequested: true }
    expect((await comment({ reasons: ["codigo_incorrecto"] })).json).toMatchObject({ errors: { revision: ["Esta revisión ya tiene una solicitud de corrección."] } })
    locked = { ...locked!, state: "aprobado" }
    expect((await comment({ reasons: ["codigo_incorrecto"] })).json).toMatchObject({ errors: { revision: ["La revisión dejó de estar disponible para solicitar corrección."] } })
  })
})
