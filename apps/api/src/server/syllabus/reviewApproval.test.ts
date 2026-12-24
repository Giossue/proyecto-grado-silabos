// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest"
import golden from "../http/__fixtures__/laravel-golden.json"
import { apiRequest, fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import { canonicalHash } from "../documents/canonicalJson"
import { SignatureRejected } from "../signatures/cmsVerifier"
import type { SignatureRow } from "../signatures/signDecision"
import { fakeNotificationTransaction, notificationWorld, recipient, type NotificationWorld } from "../notifications/testing"
import { approveReview, REVIEW_DATE_INVALID, type ReviewApprovalDeps } from "./reviewApproval"
import type { ReviewRevision } from "./reviewDetails"
import type { DetailSyllabus } from "./syllabusDetail"

const cookie = `${golden.cookieName}=${encodeURIComponent(sessionCookie(golden.sessionId))}`
const FORBIDDEN = '{"message":"No tiene permiso para hacer esto."}'
const APPROVED = '{"message":"Sílabo firmado y aprobado."}'
const CAREER = "c0000000-0000-4000-8000-000000000001"
const SYLLABUS = "01a2094b-56da-719b-a847-c1c9a1aa0584"
const REVISION = "70000000-0000-4000-8000-000000000001"
const FINGERPRINT = "cd".repeat(32)
const STATEMENT = `silabos-ueb|silabo:${SYLLABUS}|accion:aprobacion_coordinacion|huella:${FINGERPRINT}`
const KEY = "4f3c2b1a-0d9e-4c8b-a7f6-e5d4c3b2a190"
const PAUSED = "Administración pausó el proceso de sílabos: las revisiones se retoman cuando se reanude."
const ISO_NOW = new Date(NOW * 1000).toISOString().slice(0, 19) + "+00:00"
const LIBRARIAN = "b1000000-0000-4000-8000-000000000001"
const TEACHER = "a1000000-0000-4000-8000-000000000001"

let world: FakeWorld
let syllabus: DetailSyllabus
let revision: ReviewRevision
let lockedBlock: string | null
let locked: { id: string; state: string; version: number; convocationId: string; parallelId: string } | null
let latest: string | null
let stage: string | null
let approved: boolean
let verified: boolean
let notices: NotificationWorld
let signedRoles: string[]
let log: string[]
let signatures: SignatureRow[]
let approvals: { id: string; revisionId: string; key: string; fingerprint: string; approverId: string; at: number; reviewDate: string }[]
let artifacts: { id: string; revisionId: string; key: string; requestedBy: string; requestedAt: number }[]
let dispatched: string[]
let ids: number

function deps(): ReviewApprovalDeps {
  return {
    bridge: fakeDeps(world),
    store: {
      revision: async (id) => (id === revision.id ? revision : null),
      syllabus: async () => syllabus,
      userName: async () => "María José Pérez López",
    },
    settings: () => ({ trustedBundle: null, production: false, now: () => NOW, requireHolderMatch: true }),
    verify: async (content, cms) => {
      if (cms !== "firma-valida") throw new SignatureRejected("La firma no corresponde a la declaración.")
      log.push(`verify:${content}`)
      return { holder: "MARIA JOSE PEREZ LOPEZ", serial: "0C", issuer: "C=EC, CN=AUTORIDAD", validTo: NOW + 1000 }
    },
    now: () => NOW,
    newId: () => `0a000000-0000-7000-8000-${String(++ids).padStart(12, "0")}`,
    newKey: () => KEY,
    async transaction(work) {
      const staged = { signatures: [] as SignatureRow[], approvals: [] as typeof approvals, artifacts: [] as typeof artifacts, dispatched: [] as string[], log: [] as string[] }
      const result = await fakeNotificationTransaction(notices, NOW, (notifications) => work({
        notifications,
        teachersFor: async () => [TEACHER],
        librarians: async () => [LIBRARIAN],
        libraryVerified: async () => verified,
        lockedDecisionBlock: async () => {
          staged.log.push("lock:process+convocation")
          return lockedBlock
        },
        lockSyllabus: async (id) => {
          staged.log.push(`lock:syllabus:${id}`)
          return locked
        },
        approvalExists: async () => approved,
        latestRevisionId: async () => latest,
        revisionStage: async () => stage,
        insertApproval: async (row) => void staged.approvals.push(row),
        markApproved: async (id, version) => void staged.log.push(`syllabus:${id}:aprobado:${version}`),
        signed: async (_id, role) => signedRoles.includes(role),
        insertSignature: async (row) => {
          staged.signatures.push(row)
          return "f0000000-0000-4000-8000-000000000001"
        },
        exports: {
          existingArtifact: async (revisionId, key) => {
            const row = [...artifacts, ...staged.artifacts].find((item) => item.revisionId === revisionId && item.key === key)
            return row ? { id: row.id, state: "pendiente", requestedBy: row.requestedBy } : null
          },
          lockSyllabus: async (id) => id === SYLLABUS,
          lockRevision: async (id) => (id === REVISION ? { syllabusId: SYLLABUS, number: 2 } : null),
          approved: async (id) => staged.approvals.some((row) => row.revisionId === id),
          insertArtifact: async (row) => void staged.artifacts.push(row),
          dispatchExport: (id) => void staged.dispatched.push(id),
        },
      }))
      signatures.push(...staged.signatures)
      approvals.push(...staged.approvals)
      artifacts.push(...staged.artifacts)
      dispatched.push(...staged.dispatched)
      log.push(...staged.log)
      return result
    },
  }
}

async function approve(body: unknown, headers: Record<string, string> = { "content-type": "application/json" }) {
  const request = new Request(apiRequest(`/api/v1/coordination/reviews/${REVISION}/approve`, { cookie, method: "POST", headers: { "x-csrf-token": golden.csrfToken, ...headers } }), {
    body: typeof body === "string" ? body : JSON.stringify(body),
  })
  const response = await approveReview(request, REVISION, deps())
  return { status: response.status, text: await response.text() }
}

const REVIEW_DATE = "2026-11-30"
const signature = (statement = STATEMENT, cms = "firma-valida") => ({ signature: { statement, cms }, fecha_revision: REVIEW_DATE })

beforeEach(() => {
  world = {
    sessions: new Map([[golden.sessionId, { id: golden.sessionId, userId: golden.userId, payload: sessionPayload(loggedInAttributes()), lastActivity: NOW }]]),
    users: [makeUser()],
    assignments: [makeAssignment({ role: "coordinador", careerId: CAREER })],
  }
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
    version: 7,
    context: [],
  }
  revision = { id: REVISION, syllabusId: SYLLABUS, number: 2, submittedAt: NOW - 100, submittedBy: "Ana", fingerprint: FINGERPRINT }
  lockedBlock = null
  locked = { id: SYLLABUS, state: "en_revision", version: 7, convocationId: syllabus.convocationId, parallelId: "d0000000-0000-4000-8000-000000000001" }
  latest = REVISION
  stage = "coordinacion"
  approved = false
  verified = true
  notices = notificationWorld({
    users: [recipient(LIBRARIAN), recipient(TEACHER)],
    subjects: new Map([[SYLLABUS, "Biología"]]),
    emailEvents: ["coordinacion.aprobado", "silabo.pendiente_firma"],
  })
  signedRoles = ["docente", "biblioteca"]
  log = []
  signatures = []
  approvals = []
  artifacts = []
  dispatched = []
  ids = 0
})

describe("POST coordination/reviews/{revision}/approve", () => {
  it("signs and approves first, then hands the syllabus to the library without finishing it", async () => {
    revision.finalTeacherSignature = true
    verified = false
    expect(await approve(signature())).toEqual({ status: 200, text: '{"message":"Sílabo aprobado. Pasa a Biblioteca para firmar la bibliografía."}' })
    expect(signatures.map((row) => row.role)).toEqual(["coordinacion"])
    expect(approvals).toEqual([expect.objectContaining({ reviewDate: REVIEW_DATE })])
    expect([artifacts, dispatched]).toEqual([[], []])
    expect(log.some((entry) => entry.includes(":aprobado:"))).toBe(false)
    expect(notices.mails.map((mail) => [mail.to, (mail.data as { title: string }).title])).toEqual([[`${LIBRARIAN.slice(0, 4)}@ueb.edu.ec`, "Sílabo aprobado por Coordinación"]])
    expect(notices.notifications.map((row) => row.type)).toEqual(["coordinacion.aprobado"])
  })

  it("hands a syllabus the teacher signed when sending to the library too", async () => {
    verified = false
    expect(await approve(signature())).toEqual({ status: 200, text: '{"message":"Sílabo aprobado. Pasa a Biblioteca para firmar la bibliografía."}' })
    expect(approvals).toHaveLength(1)
    expect([artifacts, dispatched]).toEqual([[], []])
    expect(log.some((entry) => entry.includes(":aprobado:"))).toBe(false)
  })

  it("goes straight to the teacher's final signature when the library already signed this bibliography", async () => {
    revision.finalTeacherSignature = true
    const response = await approve(signature())
    expect(response.status).toBe(200)
    expect(response.text).toContain("Queda pendiente la firma del docente")
    expect(approvals).toHaveLength(1)
    expect(signatures).toHaveLength(1)
    expect(artifacts).toHaveLength(0)
    expect(log.some((entry) => entry.includes(":aprobado:"))).toBe(false)
    expect(notices.notifications.map((row) => [row.userId, row.type])).toEqual([[TEACHER, "silabo.pendiente_firma"]])
  })

  it("signs, records the approval with its review date, approves the syllabus and requests the PDF after commit", async () => {
    expect(await approve(signature())).toEqual({ status: 200, text: APPROVED })
    expect(log).toEqual([`verify:${STATEMENT}`, "lock:process+convocation", `lock:syllabus:${SYLLABUS}`, `syllabus:${SYLLABUS}:aprobado:8`])
    expect(signatures).toEqual([expect.objectContaining({ syllabusId: SYLLABUS, revisionId: REVISION, role: "coordinacion", userId: golden.userId, statement: STATEMENT, holder: "MARIA JOSE PEREZ LOPEZ", signedAt: NOW })])
    const fingerprint = canonicalHash({ revision_id: REVISION, revision_fingerprint: FINGERPRINT, approved_by: golden.userId, approved_at: ISO_NOW, idempotency_key: KEY })
    expect(approvals).toEqual([{ id: "0a000000-0000-7000-8000-000000000001", revisionId: REVISION, key: KEY, fingerprint, approverId: golden.userId, at: NOW, reviewDate: REVIEW_DATE }])
    expect(artifacts).toEqual([{ id: "0a000000-0000-7000-8000-000000000002", revisionId: REVISION, key: approvals[0].id, requestedBy: golden.userId, requestedAt: NOW }])
    expect(dispatched).toEqual([artifacts[0].id])
  })

  it("is idempotent once the revision is approved", async () => {
    approved = true
    expect(await approve(signature("otra", "x"))).toEqual({ status: 200, text: APPROVED })
    expect(await approve({ ...signature("otra", "x"), fecha_revision: "2020-01-01" })).toEqual({ status: 200, text: APPROVED })
    expect([signatures, approvals, artifacts, dispatched]).toEqual([[], [], [], []])
  })

  it("answers a repeated approval with where the syllabus went, without writing again", async () => {
    approved = true
    revision.finalTeacherSignature = true
    verified = false
    expect(await approve(signature("otra", "x"))).toEqual({ status: 200, text: '{"message":"Sílabo aprobado. Pasa a Biblioteca para firmar la bibliografía."}' })
    verified = true
    expect(await approve(signature("otra", "x"))).toEqual({ status: 200, text: '{"message":"Sílabo aprobado. Queda pendiente la firma del docente."}' })
    expect([signatures, approvals, artifacts, dispatched, notices.mails]).toEqual([[], [], [], [], []])
  })

  it("keeps its signature when coordination approves its own submission", async () => {
    signedRoles = ["docente", "biblioteca", "coordinacion"]
    expect(await approve({ fecha_revision: REVIEW_DATE })).toEqual({ status: 200, text: APPROVED })
    expect(signatures).toEqual([])
    expect(approvals.map((row) => [row.approverId, row.reviewDate])).toEqual([[golden.userId, REVIEW_DATE]])
    expect(artifacts.map((row) => row.key)).toEqual([approvals[0].id])
  })

  it("asks for the coordination signature and rejects a statement for another decision", async () => {
    expect(await approve({ fecha_revision: REVIEW_DATE })).toEqual({
      status: 422,
      text: '{"message":"Firme con su firma electrónica.","errors":{"signature":["Firme con su firma electrónica."]}}',
    })
    expect(await approve(signature(STATEMENT.replace("aprobacion_coordinacion", "aprobacion_biblioteca")))).toEqual({
      status: 422,
      text: '{"message":"La declaración firmada no corresponde. Vuelva a firmar.","errors":{"signature":["La declaración firmada no corresponde. Vuelva a firmar."]}}',
    })
    expect([signatures, approvals, artifacts, dispatched]).toEqual([[], [], [], []])
  })

  it("pide la fecha de revisión del calendario antes de firmar y no guarda nada sin ella", async () => {
    for (const fecha_revision of [undefined, "", "30-11-2026", "2026-02-30"]) {
      expect(await approve({ ...signature(), fecha_revision })).toEqual({
        status: 422,
        text: JSON.stringify({ message: REVIEW_DATE_INVALID, errors: { fecha_revision: [REVIEW_DATE_INVALID] } }),
      })
    }
    expect(log).toEqual([])
    expect([signatures, approvals, artifacts, dispatched]).toEqual([[], [], [], []])
  })

  it("no deja elegir una fecha de revisión fuera de las fechas del periodo", async () => {
    for (const [fecha_revision, text] of [
      ["2026-08-31", "La fecha de revisión debe estar dentro del periodo: del 01/09/2026 al 26/02/2027."],
      ["2027-02-27", "La fecha de revisión debe estar dentro del periodo: del 01/09/2026 al 26/02/2027."],
    ] as const) {
      expect(await approve({ ...signature(), fecha_revision })).toEqual({ status: 422, text: JSON.stringify({ message: text, errors: { fecha_revision: [text] } }) })
    }
    expect(await approve({ ...signature(), fecha_revision: "2026-09-01" })).toMatchObject({ status: 200 })
    expect(approvals).toEqual([expect.objectContaining({ reviewDate: "2026-09-01" })])
  })

  it("validates the signature shape like Laravel", async () => {
    expect(await approve({ signature: "firma", fecha_revision: REVIEW_DATE })).toEqual({
      status: 422,
      text: '{"message":"El campo firma electrónica debe ser una lista.","errors":{"signature":["El campo firma electrónica debe ser una lista."]}}',
    })
    expect(await approve({ signature: { statement: "", cms: "x" }, fecha_revision: REVIEW_DATE })).toEqual({
      status: 422,
      text: '{"message":"La firma no es válida.","errors":{"signature":["La firma no es válida."]}}',
    })
  })

  it("only approves the current revision while it waits for coordination", async () => {
    stage = "biblioteca"
    expect(await approve(signature())).toEqual({
      status: 422,
      text: '{"message":"La revisión ya no está pendiente de decisión de Coordinación.","errors":{"revision":["La revisión ya no está pendiente de decisión de Coordinación."]}}',
    })
    stage = "coordinacion"
    latest = "70000000-0000-4000-8000-000000000002"
    expect(await approve(signature())).toEqual({
      status: 422,
      text: '{"message":"Solo puede aprobarse la revisión vigente.","errors":{"revision":["Solo puede aprobarse la revisión vigente."]}}',
    })
    latest = REVISION
    lockedBlock = PAUSED
    expect((await approve(signature())).text).toBe(`{"message":"${PAUSED}","errors":{"revision":["${PAUSED}"]}}`)
    expect(approvals).toEqual([])
  })

  it("is forbidden to other roles and careers and blocked while the convocation is paused", async () => {
    world.assignments = [makeAssignment({ role: "bibliotecario", careerId: null, careerLabel: null })]
    expect(await approve(signature())).toEqual({ status: 403, text: FORBIDDEN })
    world.assignments = [makeAssignment({ role: "coordinador", careerId: "c0000000-0000-4000-8000-000000000002" })]
    expect(await approve(signature())).toEqual({ status: 403, text: FORBIDDEN })
    world.assignments = [makeAssignment({ role: "coordinador", careerId: CAREER })]
    syllabus = { ...syllabus, processState: "pausado" }
    expect(await approve(signature())).toEqual({ status: 403, text: `{"message":"${PAUSED}"}` })
    expect(approvals).toEqual([])
  })

  it("reads form bodies like JSON and answers Laravel's model 404 when the syllabus disappears under the lock", async () => {
    expect((await approve("signature=x", { "content-type": "application/x-www-form-urlencoded" })).status).toBe(422)
    locked = null
    const missing = await approve(signature())
    expect(missing.status).toBe(404)
    expect(missing.text).toContain("No se encontró el registro.")
    expect(approvals).toEqual([])
  })
})
