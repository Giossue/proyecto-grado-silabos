// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest"
import golden from "../http/__fixtures__/laravel-golden.json"
import signatures from "../signatures/__fixtures__/laravel-signatures-golden.json"
import { apiRequest, fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import { fakeNotificationTransaction, notificationWorld, recipient, type NotificationWorld } from "../notifications/testing"
import { canonicalHash } from "../documents/canonicalJson"
import type { SignatureRow } from "../signatures/signDecision"
import { Missing } from "../http/failures"
import { MODELS } from "../http/models"
import { TemplateValidationError } from "../configuration/templateRuntime"
import type { DetailSyllabus } from "./syllabusDetail"
import { submissionStatement, submitSyllabus, type LibrarySubmissionRow, type RevisionRow, type SubmissionDeps, type SubmissionSchedule } from "./submission"

const cookie = `${golden.cookieName}=${encodeURIComponent(sessionCookie(golden.sessionId))}`
const FORBIDDEN = '{"message":"No tiene permiso para hacer esto."}'
const CAREER = "c0000000-0000-4000-8000-000000000001"
const SYLLABUS = "01a2094b-56da-719b-a847-c1c9a1aa0584"
const KEY = "0b000000-0000-4000-8000-000000000001"
const PREVIOUS = "70000000-0000-4000-8000-000000000001"
const NEW_ID = "70000000-0000-4000-8000-0000000000ff"
const COORDINATOR = "c1000000-0000-4000-8000-000000000001"
const VERIFIER = "b1000000-0000-4000-8000-000000000002"
const WITHOUT_DOCUMENT = { schema_version: 9, template_definition: { library_sections: ["bibliografia"] }, sections: [{ key: "bibliografia", fields: [{ key: "basica", quien_llena: "docente", value: "Libro" }] }] }
const SNAPSHOT = { ...WITHOUT_DOCUMENT, word_document: { id: "d0000000-0000-4000-8000-000000000001", sha256: "a".repeat(64) } }
const FINGERPRINT = canonicalHash(SNAPSHOT)

let world: FakeWorld
let notices: NotificationWorld
let syllabus: DetailSyllabus | null
let schedule: SubmissionSchedule
let keyed: { id: string; number: number; submittedBy: string } | null
let signedRoles: string[]
let snapshot: () => Record<string, unknown>
let blocking: number | Response
let locked: { id: string; state: string; version: number; started?: boolean } | null
let latest: { id: string; number: number; correctionStage: string | null; correctionDestination?: string | null } | null
let verification: { verifiedBy: string; verifiedAt: number; snapshot: unknown; originRevisionId?: string } | null
let today: string
let log: string[]
let revisions: RevisionRow[]
let submissions: LibrarySubmissionRow[]
let stored: SignatureRow[]
let finalCandidate: { id: string; number: number; fingerprint: string; approvalId: string } | null

function deps(): SubmissionDeps {
  return {
    bridge: fakeDeps(world),
    store: {
      syllabus: async (id) => (syllabus !== null && syllabus.id === id ? syllabus : null),
      schedule: async () => schedule,
      revisionByKey: async (_id, key) => (key === KEY ? keyed : null),
      signed: async (_id, role) => signedRoles.includes(role),
      finalRevision: async () => finalCandidate,
      snapshot: async () => snapshot(),
      userName: async () => "Ana María Pérez López",
      async transaction(work) {
        log.push("begin")
        const staged = { revisions: [] as RevisionRow[], submissions: [] as LibrarySubmissionRow[], stored: [] as SignatureRow[] }
        const result = await fakeNotificationTransaction(notices, NOW, (notifications) =>
          work({
            exports: {
              existingArtifact: async () => null,
              lockSyllabus: async () => true,
              lockRevision: async () => finalCandidate ? { syllabusId: SYLLABUS, number: finalCandidate.number } : null,
              approved: async () => finalCandidate !== null,
              insertArtifact: async () => void log.push("export"),
              dispatchExport: () => void log.push("dispatch"),
            },
            notifications,
            coordinatorsForCareer: async (careerId) => (careerId === CAREER ? [COORDINATOR] : []),
            lockSyllabus: async (id) => {
              log.push(`lock:${id}`)
              return locked
            },
            revisionByKey: async (_id, key) => (key === KEY ? keyed : null),
            lockLatestRevision: async () => latest,
            snapshot: async () => snapshot(),
            createRevision: async (row) => void staged.revisions.push(row),
            lastVerification: async () => verification,
            createLibrarySubmission: async (row) => void staged.submissions.push(row),
            markSubmitted: async (id, version, now) => void log.push(`submitted:${id}:${version}:${now}`),
            finalRevision: async () => finalCandidate,
            markApproved: async () => void log.push("approved"),
            signed: async (_id, role) => signedRoles.includes(role),
            insertSignature: async (row) => {
              staged.stored.push(row)
              return "f0000000-0000-4000-8000-000000000001"
            },
          }),
        )
        revisions.push(...staged.revisions)
        submissions.push(...staged.submissions)
        stored.push(...staged.stored)
        log.push("commit")
        return result
      },
    },
    validate: async () => {
      log.push("validate")
      return blocking
    },
    payload: async (_request, _session, id) => ({ id, state: "en_revision" }),
    settings: () => ({ trustedBundle: null, production: false, now: () => signatures.now, requireHolderMatch: true }),
    verify: async () => ({ holder: "DOCENTE", serial: "1", issuer: "EC", validTo: NOW + 1000 }),
    today: () => today,
    now: () => NOW,
    newId: () => NEW_ID,
  }
}

const COORDINATOR_MAIL = `${COORDINATOR.slice(0, 4)}@ueb.edu.ec`
const mailed = () => notices.mails.map((mail) => [mail.to, (mail.data as { title: string }).title, (mail.data as { body: string }).body])

const draft = (overrides: Partial<DetailSyllabus> = {}): DetailSyllabus => ({
  id: SYLLABUS,
  state: "borrador",
  careerId: CAREER,
  convocationState: "abierto",
  processState: "abierto",
  dueOn: "2026-12-01",
  currentTeacher: true,
  writtenByUser: true,
  hasLibrarySubmission: false,
  subjectId: "a0000000-0000-4000-8000-000000000001",
  convocationId: "b0000000-0000-4000-8000-000000000001",
  subject: "Biología",
  code: "C2",
  parallel: "A",
  career: "Software",
  period: "2026-2",
  startedAt: null,
  savedAt: null,
  version: 7,
  context: [],
  ...overrides,
})

async function call(handler: typeof submitSyllabus, suffix: string, body: unknown) {
  const request = new Request(
    apiRequest(`/api/v1/teacher/syllabi/${SYLLABUS}/${suffix}`, { cookie, method: "POST", headers: { "x-csrf-token": golden.csrfToken, "content-type": "application/json" } }),
    { body: JSON.stringify(body) },
  )
  const response = await handler(request, SYLLABUS, deps())
  const text = await response.text()
  return { status: response.status, text, json: text.startsWith("{") ? (JSON.parse(text) as Record<string, unknown>) : null }
}

const statementOf = (body: unknown) => call(submissionStatement, "signing-statement", body)
const submit = (body: unknown) => call(submitSyllabus, "submit", body)
const teacherStatement = `silabos-ueb|silabo:${SYLLABUS}|accion:envio_docente|huella:${FINGERPRINT}`

beforeEach(() => {
  world = {
    sessions: new Map([[golden.sessionId, { id: golden.sessionId, userId: golden.userId, payload: sessionPayload(loggedInAttributes()), lastActivity: NOW }]]),
    users: [makeUser()],
    assignments: [makeAssignment({ careerId: CAREER })],
  }
  notices = notificationWorld({ users: [recipient(COORDINATOR)], subjects: new Map([[SYLLABUS, "Biología"]]), emailEvents: ["silabo.enviado", "silabo.reenviado_coordinacion"] })
  syllabus = draft()
  schedule = { convocationState: "abierto", processState: "abierto", startsOn: "2026-11-01", dueOn: "2026-12-01" }
  keyed = null
  signedRoles = []
  snapshot = () => structuredClone(SNAPSHOT)
  blocking = 0
  locked = { id: SYLLABUS, state: "borrador", version: 7 }
  latest = null
  verification = null
  today = "2026-11-23"
  log = []
  revisions = []
  submissions = []
  stored = []
  finalCandidate = null
})

describe("POST teacher/syllabi/{s}/signing-statement", () => {
  it("returns the statement over the snapshot fingerprint and whether the teacher still has to sign", async () => {
    expect(await statementOf({ version_bloqueo: 7 })).toEqual({ status: 200, text: JSON.stringify({ statement: teacherStatement, required: true }), json: expect.anything() })
    signedRoles = ["docente"]
    expect((await statementOf({ version_bloqueo: 7 })).json).toEqual({ statement: teacherStatement, required: false })
  })

  it("only lets the current teacher of a running convocation ask for it", async () => {
    world.assignments = [makeAssignment({ careerId: "c0000000-0000-4000-8000-000000000099" })]
    expect((await statementOf({ version_bloqueo: 7 })).text).toBe(FORBIDDEN)
    world.assignments = [makeAssignment({ careerId: CAREER })]
    syllabus = draft({ currentTeacher: false })
    expect((await statementOf({ version_bloqueo: 7 })).status).toBe(403)
    syllabus = draft({ processState: "pausado" })
    expect((await statementOf({ version_bloqueo: 7 })).status).toBe(403)
    syllabus = draft({ state: "aprobado" })
    expect((await statementOf({ version_bloqueo: 7 })).status).toBe(403)
  })

  it("validates the lock version, the state, the calendar and the version like Laravel", async () => {
    expect((await statementOf({})).json).toEqual({ message: "El campo versión de edición es obligatorio.", errors: { version_bloqueo: ["El campo versión de edición es obligatorio."] } })
    syllabus = draft({ state: "en_revision" })
    expect((await statementOf({ version_bloqueo: 7 })).json).toEqual({ message: "El sílabo todavía no está listo para la firma final.", errors: { syllabus: ["El sílabo todavía no está listo para la firma final."] } })
    syllabus = draft()
    schedule = { ...schedule, startsOn: "2026-11-30" }
    expect((await statementOf({ version_bloqueo: 7 })).json).toMatchObject({ errors: { deadline: ["El proceso de sílabos todavía no inicia; podrá enviar a partir del 30/11/2026."] } })
    schedule = { ...schedule, startsOn: "2026-11-01", dueOn: "2026-11-20" }
    expect((await statementOf({ version_bloqueo: 7 })).json).toMatchObject({ errors: { deadline: ["El plazo de entrega venció el 20/11/2026. Pida una prórroga a Administración."] } })
    schedule = { ...schedule, dueOn: "2026-12-01" }
    const conflict = await statementOf({ version_bloqueo: 6 })
    expect(conflict.status).toBe(409)
    expect(conflict.json).toEqual({ message: "El borrador cambió en otra sesión. Recarga antes de continuar.", code: "conflicto_version_borrador", version_bloqueo_actual: 7 })
  })

  it("answers Laravel's model 404 when the snapshot cannot be built because the template is gone", async () => {
    snapshot = () => {
      throw new Missing(MODELS.template)
    }
    expect(await statementOf({ version_bloqueo: 7 })).toMatchObject({ status: 404 })
  })
})

describe("POST teacher/syllabi/{s}/submit", () => {
  const signature = () => ({ statement: teacherStatement, cms: "firma" })

  it("requires the final signature after coordination approves and only then generates the document", async () => {
    syllabus = draft({ state: "en_revision" })
    locked = { id: SYLLABUS, state: "en_revision", version: 7 }
    finalCandidate = { id: PREVIOUS, number: 2, fingerprint: FINGERPRINT, approvalId: KEY }
    expect((await statementOf({ version_bloqueo: 7 })).json).toEqual({ statement: teacherStatement, required: true })
    expect((await submit({ version_bloqueo: 7, idempotency_key: KEY })).status).toBe(422)
    expect(stored).toHaveLength(0)
    const result = await submit({ version_bloqueo: 7, idempotency_key: KEY, signature: signature() })
    expect(result.status).toBe(200)
    expect(stored).toMatchObject([{ revisionId: PREVIOUS, role: "docente" }])
    expect(log).toContain("approved")
    expect(log).toContain("export")
  })

  it("rejects people who cannot submit and malformed requests before anything else", async () => {
    syllabus = draft({ currentTeacher: false })
    expect((await submit({ version_bloqueo: 7, idempotency_key: KEY })).text).toBe(FORBIDDEN)
    syllabus = draft()
    expect((await submit({ version_bloqueo: "x", idempotency_key: "nope" })).json).toEqual({
      message: "El campo versión de edición debe ser un número entero. (y 1 error más)",
      errors: { version_bloqueo: ["El campo versión de edición debe ser un número entero."], idempotency_key: ["El campo identificador de la solicitud debe ser un UUID válido."] },
    })
    expect((await submit({ version_bloqueo: 7, idempotency_key: KEY, signature: "texto" })).json).toMatchObject({ errors: { signature: ["El campo firma electrónica debe ser una lista."] } })
    expect((await submit({ version_bloqueo: 7, idempotency_key: KEY, signature: { statement: "x" } })).json).toEqual({ message: "La firma no es válida.", errors: { signature: ["La firma no es válida."] } })
    expect(log).toEqual([])
  })

  it("replays the revision already sent with the same key without writing again", async () => {
    keyed = { id: PREVIOUS, number: 3, submittedBy: golden.userId }
    syllabus = draft({ state: "en_revision" })
    expect((await submit({ version_bloqueo: 1, idempotency_key: KEY })).json).toEqual({ message: "Revisión 3 enviada.", syllabus: { id: SYLLABUS, state: "en_revision" } })
    expect(log).toEqual([])
    keyed = { id: PREVIOUS, number: 3, submittedBy: "someone-else" }
    expect(await submit({ version_bloqueo: 1, idempotency_key: KEY })).toMatchObject({ status: 403, text: '{"message":""}' })
  })

  it("stops when the validation still has blocking errors", async () => {
    blocking = 2
    expect((await submit({ version_bloqueo: 7, idempotency_key: KEY, signature: signature() })).json).toEqual({
      message: "Corrija los errores determinísticos antes de enviar.",
      errors: { validation: ["Corrija los errores determinísticos antes de enviar."] },
    })
    expect(log).toEqual(["validate"])
  })

  it("does not send until the template has its document", async () => {
    snapshot = () => structuredClone(WITHOUT_DOCUMENT)
    expect(await submit({ version_bloqueo: 7, idempotency_key: KEY })).toMatchObject({
      status: 422,
      json: {
        message: "La plantilla todavía no tiene su documento. Avise a Administración.",
        errors: { syllabus: ["La plantilla todavía no tiene su documento. Avise a Administración."] },
      },
    })
    expect(log).toEqual([])
    expect(revisions).toEqual([])
    snapshot = () => structuredClone(SNAPSHOT)
    expect((await submit({ version_bloqueo: 7, idempotency_key: KEY })).status).toBe(200)
  })

  it("looks for the document again in the snapshot that it freezes", async () => {
    let built = 0
    snapshot = () => structuredClone(built++ === 0 ? SNAPSHOT : WITHOUT_DOCUMENT)
    expect((await submit({ version_bloqueo: 7, idempotency_key: KEY })).status).toBe(422)
    expect(log).not.toContain("commit")
    expect(revisions).toEqual([])
  })

  it("answers a validation error when the form has a question that cannot be shown", async () => {
    snapshot = () => {
      throw new TemplateValidationError({ template: ["Las opciones de la respuesta no son válidas."] })
    }
    expect(await submit({ version_bloqueo: 7, idempotency_key: KEY })).toMatchObject({ status: 422, json: { errors: { template: ["Las opciones de la respuesta no son válidas."] } } })
    expect(revisions).toEqual([])
  })

  it("sends the first revision without requiring the teacher's signature", async () => {
    const response = await submit({ version_bloqueo: 7, idempotency_key: KEY })
    expect(response.status).toBe(200)
    expect(revisions).toHaveLength(1)
    expect(stored).toEqual([])
  })

  it("sends the first revision: snapshot, fingerprint, signature, library submission, state and notice", async () => {
    signedRoles = ["docente"]
    const response = await submit({ version_bloqueo: 7, idempotency_key: KEY })
    expect(response).toMatchObject({ status: 200, json: { message: "Revisión 1 enviada.", syllabus: { id: SYLLABUS, state: "en_revision" } } })
    expect(revisions).toEqual([{ id: NEW_ID, syllabusId: SYLLABUS, previousId: null, number: 1, key: KEY, version: 7, snapshot: SNAPSHOT, fingerprint: FINGERPRINT, submittedBy: golden.userId, submittedAt: NOW }])
    expect(submissions).toEqual([{ revisionId: NEW_ID, verifiedBy: null, verifiedAt: null, inherited: false }])
    expect(log).toEqual(["validate", "begin", `lock:${SYLLABUS}`, `submitted:${SYLLABUS}:8:${NOW}`, "commit"])
    expect(notices.notifications).toEqual([])
    expect(mailed()).toEqual([[COORDINATOR_MAIL, "Sílabo enviado", "Revise y apruebe el sílabo de Biología, revisión 1."]])
  })

  it("sends a syllabus the teacher opened and left as it came, without writing anything", async () => {
    signedRoles = ["docente"]
    syllabus = draft({ state: "sin_iniciar", started: true })
    locked = { id: SYLLABUS, state: "sin_iniciar", version: 7, started: true }
    const response = await submit({ version_bloqueo: 7, idempotency_key: KEY })
    expect(response).toMatchObject({ status: 200, json: { message: "Revisión 1 enviada.", syllabus: { id: SYLLABUS, state: "en_revision" } } })
    expect(log).toEqual(["validate", "begin", `lock:${SYLLABUS}`, `submitted:${SYLLABUS}:8:${NOW}`, "commit"])
  })

  it("does not send a syllabus that was never opened", async () => {
    signedRoles = ["docente"]
    syllabus = draft({ state: "sin_iniciar", started: false })
    locked = { id: SYLLABUS, state: "sin_iniciar", version: 7, started: false }
    const response = await submit({ version_bloqueo: 7, idempotency_key: KEY })
    expect(response.status).not.toBe(200)
    expect(revisions).toEqual([])
  })

  it("carries the library verification when coordination returned it and the bibliography did not change", async () => {
    signedRoles = ["docente"]
    syllabus = draft({ state: "correccion_solicitada" })
    locked = { id: SYLLABUS, state: "correccion_solicitada", version: 7 }
    latest = { id: PREVIOUS, number: 2, correctionStage: "coordinacion" }
    verification = { verifiedBy: VERIFIER, verifiedAt: NOW - 100, snapshot: structuredClone(SNAPSHOT) }
    await submit({ version_bloqueo: 7, idempotency_key: KEY })
    expect(revisions[0]).toMatchObject({ previousId: PREVIOUS, number: 3 })
    expect(submissions).toEqual([{ revisionId: NEW_ID, verifiedBy: VERIFIER, verifiedAt: NOW - 100, inherited: true }])
    expect(notices.notifications).toEqual([])
    expect(mailed()).toEqual([[COORDINATOR_MAIL, "Sílabo corregido para revisar", "El docente corrigió el sílabo de Biología, revisión 3. Revíselo de nuevo."]])
  })

  it("sends a correction asked by the library back to coordination first, without the library signature", async () => {
    signedRoles = ["docente"]
    syllabus = draft({ state: "correccion_solicitada" })
    locked = { id: SYLLABUS, state: "correccion_solicitada", version: 7 }
    latest = { id: PREVIOUS, number: 2, correctionStage: "biblioteca" }
    verification = { verifiedBy: VERIFIER, verifiedAt: NOW - 100, snapshot: structuredClone(SNAPSHOT) }
    await submit({ version_bloqueo: 7, idempotency_key: KEY })
    expect(submissions).toEqual([{ revisionId: NEW_ID, verifiedBy: null, verifiedAt: null, inherited: false }])
    expect(log).toContain(`submitted:${SYLLABUS}:8:${NOW}`)
    expect(mailed()).toEqual([[COORDINATOR_MAIL, "Sílabo corregido para revisar", "El docente corrigió el sílabo de Biología, revisión 3. Revíselo de nuevo."]])
  })

  it("goes back to the library when the bibliography changed or the library asked for the correction", async () => {
    signedRoles = ["docente"]
    syllabus = draft({ state: "correccion_solicitada" })
    locked = { id: SYLLABUS, state: "correccion_solicitada", version: 7 }
    latest = { id: PREVIOUS, number: 2, correctionStage: "coordinacion" }
    verification = { verifiedBy: VERIFIER, verifiedAt: NOW - 100, snapshot: { ...SNAPSHOT, sections: [{ key: "bibliografia", fields: [{ key: "basica", quien_llena: "docente", value: "Otro" }] }] } }
    await submit({ version_bloqueo: 7, idempotency_key: KEY })
    expect(submissions[0]).toMatchObject({ verifiedBy: null, inherited: false })
    expect(notices.notifications).toEqual([])
    latest = { id: PREVIOUS, number: 2, correctionStage: "biblioteca" }
    notices.notifications = []
    await submit({ version_bloqueo: 7, idempotency_key: KEY })
    expect(notices.notifications).toEqual([])
  })

  it.each(["biblioteca", "coordinacion"] as const)("follows coordination's explicit destination: %s", async (destination) => {
    signedRoles = ["docente"]
    syllabus = draft({ state: "correccion_solicitada" })
    locked = { id: SYLLABUS, state: "correccion_solicitada", version: 7 }
    latest = { id: PREVIOUS, number: 2, correctionStage: "coordinacion", correctionDestination: destination }
    verification = { verifiedBy: VERIFIER, verifiedAt: NOW - 100, snapshot: { ...SNAPSHOT, sections: [] } }
    await submit({ version_bloqueo: 7, idempotency_key: KEY })
    expect(submissions[0]).toMatchObject(destination === "coordinacion"
      ? { verifiedBy: VERIFIER, inherited: true }
      : { verifiedBy: null, inherited: false })
  })

  it("keeps the original library revision when coordination sends a correction directly back to itself", async () => {
    syllabus = draft({ state: "correccion_solicitada" })
    locked = { id: SYLLABUS, state: "correccion_solicitada", version: 7 }
    latest = { id: PREVIOUS, number: 2, correctionStage: "coordinacion", correctionDestination: "coordinacion" }
    verification = { verifiedBy: VERIFIER, verifiedAt: NOW - 100, snapshot: SNAPSHOT, originRevisionId: PREVIOUS }
    await submit({ version_bloqueo: 7, idempotency_key: KEY })
    expect(submissions[0]).toMatchObject({ inherited: true, originRevisionId: PREVIOUS })
  })

  it("re-checks the version and the state under the lock", async () => {
    signedRoles = ["docente"]
    locked = { id: SYLLABUS, state: "borrador", version: 9 }
    const conflict = await submit({ version_bloqueo: 7, idempotency_key: KEY })
    expect(conflict).toMatchObject({ status: 409, json: { version_bloqueo_actual: 9 } })
    locked = { id: SYLLABUS, state: "en_revision", version: 7 }
    expect((await submit({ version_bloqueo: 7, idempotency_key: KEY })).json).toEqual({
      message: "La transición de envío ya no está permitida.",
      errors: { syllabus: ["La transición de envío ya no está permitida."] },
    })
    expect(revisions).toEqual([])
  })
})
