// @vitest-environment node
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest"
import golden from "../http/__fixtures__/laravel-golden.json"
import { apiRequest, fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import { goldenTemplate } from "../configuration/testing"
import type { LibraryReviewRepository } from "../library/reviews"
import { coordinationReviewDetail, coordinationReviewPdf, libraryReviewDetail, type ReviewDetailStore, type ReviewRevision } from "./reviewDetails"
import type { HistoryEntry } from "./reviewTimeline"
import type { DetailRevision, DetailSyllabus, ReviewComment } from "./syllabusDetail"
import type { SignatureRecord } from "./snapshotDocuments"
import type { ApprovedPdf, SyllabusPdfDeps } from "./syllabusPdf"
import type { WordChoice } from "../documents/syllabusExportStore"

const MISSING_RECORD = JSON.stringify({ message: "No se encontró el registro." })

const cookie = `${golden.cookieName}=${encodeURIComponent(sessionCookie(golden.sessionId))}`
const EMPTY_403 = '{"message":""}'
const CAREER = "c0000000-0000-4000-8000-000000000001"
const SYLLABUS = "50000000-0000-4000-8000-000000000001"
const FIRST = "70000000-0000-4000-8000-000000000001"
const SECOND = "70000000-0000-4000-8000-000000000002"
const COORDINATOR = "90000000-0000-4000-8000-000000000001"

let root: string
let world: FakeWorld
let syllabus: DetailSyllabus
let revisions: ReviewRevision[]
let history: HistoryEntry[]
let signatures: SignatureRecord[]
let submission: Awaited<ReturnType<ReviewDetailStore["librarySubmission"]>>
let comments: ReviewComment[]
let facts: Awaited<ReturnType<ReviewDetailStore["signedFacts"]>>
let shownSnapshot: Record<string, unknown>
let snapshots: Map<string, unknown>
let editable: ReadonlySet<string>

const template = goldenTemplate()
const field = template.sections[0].blocks[0].fields[0]
const snapshot = {
  identification: { subject: "Biología" },
  template_definition: template.definition,
  template_variables: { nombre_asignatura: "Biología" },
  sections: [
    { key: "datos", title: "Datos", fields: [{ definition_id: field.id, key: field.key, label: field.label, quien_llena: "carrera", document: { type: "doc", content: [{ type: "paragraph" }] } }] },
    { key: "bibliografia", title: "Bibliografía", orientation: "landscape", fields: [] },
  ],
}

const store = (): ReviewDetailStore => ({
  revision: async (id) => revisions.find((item) => item.id === id.toLowerCase()) ?? null,
  syllabus: async () => syllabus,
  teachers: async () => ["Ana Pérez", "Ana Pérez"],
  history: async () => history,
  snapshot: async (id) => snapshots.get(id) ?? shownSnapshot,
  signatures: async () => signatures,
  librarySubmission: async () => submission,
  userName: async (id) => (id === COORDINATOR ? "Coordinadora" : null),
  comments: async (_id, stage) => comments.filter((comment) => comment.stage === stage),
  signedFacts: async () => facts,
})

const libraryReviews = (): LibraryReviewRepository => ({
  page: async () => ({ total: 0, items: [] }),
  approved: async () => ({ total: 0, ids: [] }),
  summaries: async () => new Map([[SYLLABUS, { subject: "Biología", code: "C2", faculty: "Ciencias", career: "Software", period: "2026-2", parallel: "A", teachers: ["Ana Pérez"] }]]),
  userNames: async () => new Map(),
  faculties: async () => [],
  pastPeriods: async () => [],
  pastCareers: async () => [],
  existing: async () => 0,
})

let approvedRevisions: DetailRevision[]
const syllabusStore = () => ({
  revisions: async () => approvedRevisions,
  signedFacts: async () => ({ coordination: null, verification: null }),
})

const deps = () => ({ bridge: fakeDeps(world), store: store(), libraryReviews: libraryReviews(), logos: { faculty: async () => null }, syllabusStore: syllabusStore(), editableFields: async () => editable })

const entry = (overrides: Partial<HistoryEntry> = {}): HistoryEntry => ({
  id: FIRST,
  number: 1,
  submittedAt: "2026-11-18T11:06:40+00:00",
  submittedBy: "Ana Pérez",
  coordination: null,
  approval: null,
  library: { verifiedAt: null, verifier: null, inherited: false },
  correction: null,
  ...overrides,
})

const revision = (overrides: Partial<ReviewRevision> = {}): ReviewRevision => ({
  id: FIRST,
  syllabusId: SYLLABUS,
  number: 1,
  submittedAt: 1795000000,
  submittedBy: "Ana Pérez",
  fingerprint: "a".repeat(64),
  ...overrides,
})

async function call(handler: (request: Request, id: string, input: Parameters<typeof libraryReviewDetail>[2]) => Promise<Response>, url: string, id: string) {
  const response = await handler(apiRequest(url, { cookie }), id, deps())
  const text = await response.text()
  return { status: response.status, text, json: text.startsWith("{") ? (JSON.parse(text) as Record<string, ReturnType<typeof JSON.parse>>) : null }
}

const coordination = (id = FIRST) => call(coordinationReviewDetail, `/api/v1/coordination/reviews/${id}`, id)
const library = (id = FIRST, query = "") => call(libraryReviewDetail, `/api/v1/library/reviews/${id}${query}`, id)

beforeAll(async () => {
  root = await mkdtemp(path.join(tmpdir(), "silabos-reviews-"))
  process.env.STORAGE_PATH = path.join(root, "storage", "app")
  process.env.PUBLIC_ASSETS_PATH = path.join(root, "public")
})

afterAll(async () => {
  delete process.env.STORAGE_PATH
  delete process.env.PUBLIC_ASSETS_PATH
  await rm(root, { recursive: true, force: true })
})

beforeEach(() => {
  approvedRevisions = []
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
    startedAt: null,
    savedAt: null,
    version: 4,
    context: {},
  }
  revisions = [revision()]
  history = [entry({ library: { verifiedAt: "2026-11-19T10:00:00+00:00", verifier: "Bibliotecario", inherited: false } })]
  signatures = []
  facts = { coordination: null, verification: null }
  shownSnapshot = snapshot
  snapshots = new Map()
  editable = new Set()
  submission = { sentAt: 1795000000, sentBy: "Ana Pérez", verifiedAt: null, verifiedBy: null, state: "pendiente", outcome: null, responsibleId: null }
  comments = []
})

const APPROVED = {
  coordination: { at: "2026-11-19T10:00:00+00:00", reviewerId: "coord", reviewer: "Coordinadora" },
  approval: { at: "2026-11-19T10:00:00+00:00", approverId: "coord", approver: "Coordinadora" },
}

describe("GET coordination/reviews/{revision}", () => {
  it("lets coordination decide a new revision first, before the library signs it", async () => {
    history = [entry()]
    const { json } = await coordination()
    expect(json).toMatchObject({
      syllabus: { state: "en_revision", stage: "coordinacion" },
      my_stage: "coordinacion",
      can_decide: true,
      signing_statement: `silabos-ueb|silabo:${SYLLABUS}|accion:aprobacion_coordinacion|huella:${"a".repeat(64)}`,
    })
  })

  it("after its approval, shows the library and then the teacher's final signature, with nothing left for coordination to decide", async () => {
    revisions = [revision({ finalTeacherSignature: true })]
    history = [entry(APPROVED)]
    expect((await coordination()).json).toMatchObject({ syllabus: { stage: "biblioteca" }, can_decide: false, signing_statement: null })
    history = [entry({ ...APPROVED, library: { verifiedAt: "2026-11-20T10:00:00+00:00", verifier: "Bibliotecaria", inherited: false } })]
    expect((await coordination()).json).toMatchObject({ syllabus: { stage: "docente" }, can_decide: false, signing_statement: null })
  })

  it("lists the library signature after the coordination approval when both happen at the same time", async () => {
    history = [entry({ ...APPROVED, library: { verifiedAt: "2026-11-19T10:00:00+00:00", verifier: "Bibliotecaria", inherited: false } })]
    const { json } = await coordination()
    expect(json!.timeline.map((event: { kind: string }) => event.kind)).toEqual(["biblioteca_verifico", "aprobado", "enviado"])
  })

  it("lets the coordinator decide the current revision once the library verified it, with the signing statement", async () => {
    const { status, json } = await coordination()
    expect(status).toBe(200)
    expect(Object.keys(json!)).toEqual([
      "syllabus", "my_stage", "can_decide", "signing_statement", "signatures", "presentation", "revision", "history", "timeline",
      "correction_request", "previous_comments", "decisions_allowed", "convocation_closed", "decision_block", "reset",
    ])
    expect(json).toMatchObject({
      syllabus: { id: SYLLABUS, subject: "Biología", code: "C2", period: "2026-2", state: "en_revision", stage: "coordinacion", teachers: ["Ana Pérez", "Ana Pérez"] },
      my_stage: "coordinacion",
      can_decide: true,
      signing_statement: `silabos-ueb|silabo:${SYLLABUS}|accion:aprobacion_coordinacion|huella:${"a".repeat(64)}`,
      signatures: [],
      revision: { id: FIRST, number: 1, submitted_at: "2026-11-18T11:06:40+00:00", submitted_by: "Ana Pérez", is_current: true },
      history: [{ id: FIRST, number: 1, submitted_at: "2026-11-18T11:06:40+00:00", submitted_by: "Ana Pérez", coordination_reviewed_at: null, coordination_reviewed_by: null, approved_at: null, approved_by: null }],
      timeline: [
        { kind: "biblioteca_verifico", at: "2026-11-19T10:00:00+00:00", revision_id: FIRST, revision_number: 1, by: "Bibliotecario", comment: null, previous_id: null },
        { kind: "enviado", at: "2026-11-18T11:06:40+00:00", revision_id: FIRST, revision_number: 1, by: "Ana Pérez", comment: null, previous_id: null },
      ],
      correction_request: null,
      decisions_allowed: true,
      convocation_closed: false,
      decision_block: null,
      reset: { allowed: false, erases_history: false, revisions: 1, signatures: 0, has_pdf: false },
    })
    expect(json!.presentation.logos).toEqual({ institution: "http://localhost:3000/logos/institucion?v=0", faculty: "http://localhost:3000/images/silabo/facultad.jpeg?v=0" })
    expect(json!.revision.snapshot.sections[1]).toMatchObject({ key: "bibliografia", orientation: "landscape", fields: [] })
    expect(json!.revision.snapshot.sections[0].fields[0]).toMatchObject({ id: field.id, quien_llena: "carrera", teacher_editable: false, required: false })
  })

  it("muestra a Coordinación las firmas hechas y las fechas elegidas, como el PDF", async () => {
    shownSnapshot = { ...snapshot, delivery_date: "2026-11-17" }
    facts = { coordination: { reviewer: "Coordinadora", at: Date.parse("2026-11-20T15:00:00Z") / 1000, reviewDate: "2026-11-19" }, verification: null }
    signatures = [{ role: "docente", certificateName: "ANA PEREZ", serial: "123", issuer: "CN=Entidad", signedAt: Date.parse("2026-11-18T11:06:00Z") / 1000 } as SignatureRecord]
    const { json } = await coordination()
    const variables = json!.revision.snapshot.template_variables
    expect(variables.fecha_entrega).toBe("17-11-2026")
    expect(variables.fecha_revision).toBe("19-11-2026")
    expect(variables.firma_docente).toContain("Firmado electrónicamente por:\nANA PEREZ")
    expect(variables.firma_docente).not.toContain("Firma del docente")
  })

  it("orders a resubmission after a coordination correction and blocks decisions while Administración keeps the process paused", async () => {
    syllabus = { ...syllabus, processState: "pausado" }
    revisions = [revision(), revision({ id: SECOND, number: 2, submittedAt: 1795100000 })]
    history = [
      entry({ correction: { stage: "coordinacion", at: "2026-11-19T12:00:00+00:00", by: "Coordinadora", justification: "Ajuste la bibliografía." } }),
      entry({ id: SECOND, number: 2, submittedAt: "2026-11-19T14:53:20+00:00" }),
    ]
    const { json } = await coordination(FIRST)
    expect(json).toMatchObject({
      syllabus: { stage: null },
      can_decide: false,
      signing_statement: null,
      revision: { is_current: false },
      correction_request: { justification: "Ajuste la bibliografía.", stage: "coordinacion", requested_by: "Coordinadora", requested_at: "2026-11-19T12:00:00+00:00" },
      decisions_allowed: false,
      convocation_closed: false,
      decision_block: "Administración pausó el proceso de sílabos: las revisiones se retoman cuando se reanude.",
    })
    expect(json!.timeline.map((event: { kind: string; previous_id: string | null }) => [event.kind, event.previous_id])).toEqual([
      ["enviado", FIRST],
      ["correccion", null],
      ["enviado", null],
    ])
  })

  it("adds the teacher's final signature to the timeline after the coordination approval", async () => {
    revisions = [revision({ finalTeacherSignature: true })]
    history = [
      entry({
        library: { verifiedAt: "2026-11-18T12:00:00+00:00", verifier: "Bibliotecaria", inherited: false },
        coordination: { at: "2026-11-19T10:00:00+00:00", reviewerId: "coord", reviewer: "Coordinadora" },
        approval: { at: "2026-11-19T10:00:00+00:00", approverId: "coord", approver: "Coordinadora" },
        teacherSignature: { at: "2026-11-20T08:30:00+00:00", by: "Ana Pérez" },
      }),
    ]
    const { json } = await coordination(FIRST)
    expect(json!.timeline.map((event: { kind: string; at: string; by: string | null }) => [event.kind, event.at, event.by])).toEqual([
      ["docente_firmo", "2026-11-20T08:30:00+00:00", "Ana Pérez"],
      ["aprobado", "2026-11-19T10:00:00+00:00", "Coordinadora"],
      ["biblioteca_verifico", "2026-11-18T12:00:00+00:00", "Bibliotecaria"],
      ["enviado", "2026-11-18T11:06:40+00:00", "Ana Pérez"],
    ])
  })

  it("tells which fields Coordinación can comment and marks the text that comes from the malla", async () => {
    const paragraph = (...content: unknown[]) => ({ type: "doc", content: [{ type: "paragraph", content }] })
    shownSnapshot = {
      ...snapshot,
      template_variables: { codigo_asignatura: "SW-1", nombre_docente: "Ana Pérez" },
      sections: [
        {
          key: "datos",
          title: "Datos",
          fields: [
            {
              key: field.key,
              label: field.label,
              quien_llena: "carrera",
              document: paragraph({ type: "text", text: "Código: " }, { type: "variable", attrs: { id: "codigo_asignatura" } }, { type: "text", text: " · Docente: " }, { type: "variable", attrs: { id: "nombre_docente" } }),
            },
            { key: "objetivo_general", label: "Objetivo general", quien_llena: "carrera", document: paragraph({ type: "text", text: "Formar" }) },
            { key: "indicadores_evaluacion", label: "Indicadores", quien_llena: "institucional", document: paragraph({ type: "text", text: "Parcial 1" }) },
          ],
        },
      ],
    }
    editable = new Set([field.key])
    const { json } = await coordination()
    const fields = json!.revision.snapshot.sections[0].fields
    expect(fields.map((item: { key: string; commentable: boolean }) => [item.key, item.commentable])).toEqual([
      [field.key, true],
      ["objetivo_general", false],
      ["indicadores_evaluacion", false],
    ])
    expect(fields[0].document.content[0].content).toEqual([
      { type: "text", text: "Código: " },
      { type: "text", text: "SW-1", marks: [{ type: "origin", attrs: { source: "malla" } }] },
      { type: "text", text: " · Docente: " },
      { type: "text", text: "Ana Pérez", marks: [] },
    ])
  })

  it("shows each comment of the previous coordination correction with its field before and after", async () => {
    const valued = (text: string) => ({
      ...snapshot,
      sections: [{ key: "datos", title: "Datos", fields: [{ key: field.key, label: field.label, quien_llena: "carrera", value: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] } }] }],
    })
    snapshots = new Map([
      [FIRST, valued("Antes")],
      [SECOND, valued("Ahora")],
    ])
    revisions = [revision(), revision({ id: SECOND, number: 2, submittedAt: 1795100000 })]
    history = [
      entry({ correction: { stage: "coordinacion", at: "2026-11-19T12:00:00+00:00", by: "Coordinadora", justification: "Datos › Fila 2: Corrija el texto." } }),
      entry({ id: SECOND, number: 2, submittedAt: "2026-11-19T14:53:20+00:00", library: { verifiedAt: "2026-11-19T16:00:00+00:00", verifier: "Bibliotecario", inherited: false } }),
    ]
    const anchored = { section_key: "datos", field_key: field.key, label: "Datos", part: "Fila 2", quote: "Antes", text: "Corrija el texto." }
    comments = [{ stage: "coordinacion", comment: "Datos › Fila 2: Corrija el texto.", commented_at: "2026-11-19T12:00:00+00:00", commented_by: "Coordinadora", revision_number: 1, field_comments: [anchored] }]
    const { json } = await coordination(SECOND)
    expect(json!.previous_comments).toEqual({
      revision_number: 1,
      commented_by: "Coordinadora",
      commented_at: "2026-11-19T12:00:00+00:00",
      note: null,
      comments: [{ ...anchored, before: valued("Antes").sections[0].fields[0].value, after: valued("Ahora").sections[0].fields[0].value, changed: true }],
    })
    expect((await coordination(FIRST)).json!.correction_request.comments).toEqual([anchored])
  })

  it("has no previous comments for a first revision or after a correction with only a note", async () => {
    expect((await coordination()).json!.previous_comments).toBeNull()
  })

  it("forbids the review to a coordinator of another career and leaves unknown revisions to Laravel", async () => {
    world.assignments = [makeAssignment({ role: "coordinador", careerId: "c0000000-0000-4000-8000-000000000009" })]
    expect(await coordination()).toMatchObject({ status: 403, text: EMPTY_403 })
    expect(await coordination("70000000-0000-4000-8000-000000000099")).toMatchObject({ status: 404, text: MISSING_RECORD })
    expect(await coordination("x")).toMatchObject({ status: 404, text: MISSING_RECORD })
  })
})

describe("GET coordination/reviews/{revision}/pdf", () => {
  const WORD = { id: "d0000000-0000-4000-8000-000000000001", sha256: "f".repeat(64) }
  const PDF = Buffer.from("%PDF-1.7\nrevisión\n%%EOF\n")
  const STORED = Buffer.from("%PDF-1.7\nguardado al aprobar\n%%EOF\n")
  let printed: { snapshot: Record<string, unknown>; word: WordChoice }[]
  let stored: ApprovedPdf
  let asked: string[]

  const documents = (overrides: Partial<SyllabusPdfDeps> = {}): Pick<SyllabusPdfDeps, "pdf" | "approvedPdf"> => ({
    pdf: async (snapshot, word) => (printed.push({ snapshot, word }), PDF),
    approvedPdf: async (revisionId) => (asked.push(revisionId), stored),
    ...overrides,
  })
  const pdf = (id = FIRST, overrides: Partial<SyllabusPdfDeps> = {}) => coordinationReviewPdf(apiRequest(`/api/v1/coordination/reviews/${id}/pdf`, { cookie }), id, deps(), documents(overrides))
  const message = async (response: Response) => [response.status, await response.text()]

  beforeEach(() => {
    printed = []
    stored = null
    asked = []
    shownSnapshot = { ...snapshot, word_document: WORD }
  })

  it("gives the coordinator of the career the PDF of the revision in review, with the current Word and the signatures and dates the review shows", async () => {
    shownSnapshot = { ...snapshot, word_document: WORD, delivery_date: "2026-11-17" }
    facts = { coordination: { reviewer: "Coordinadora", at: Date.parse("2026-11-20T15:00:00Z") / 1000, reviewDate: "2026-11-19" }, verification: null }
    signatures = [{ role: "docente", certificateName: "ANA PEREZ", serial: "123", issuer: "CN=Entidad", signedAt: Date.parse("2026-11-18T11:06:00Z") / 1000 } as SignatureRecord]
    const response = await pdf()
    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toBe("application/pdf")
    expect(response.headers.get("cache-control")).toBe("no-store, private")
    expect(response.headers.get("content-disposition")).toBe("inline; filename=silabo.pdf")
    expect(Buffer.from(await response.arrayBuffer())).toEqual(PDF)
    expect(printed.map((item) => item.word)).toEqual(["current"])
    const shown = (await coordination()).json!.revision.snapshot.template_variables
    const variables = printed[0]!.snapshot.template_variables as Record<string, string>
    expect(variables).toEqual(shown)
    expect(variables.fecha_revision).toBe("19-11-2026")
    expect(variables.firma_docente).toContain("Firmado electrónicamente por:\nANA PEREZ")
  })

  it("prints an earlier revision of the syllabus with the Word it was sent with", async () => {
    revisions = [revision(), revision({ id: SECOND, number: 2 })]
    history = [entry({ correction: { stage: "coordinacion", at: "2026-11-19T10:00:00+00:00", by: "Coordinadora", justification: "Corregir" } }), entry({ id: SECOND, number: 2 })]
    snapshots = new Map([[FIRST, { ...snapshot, word_document: WORD, answers: { tema: "Primera" } }]])
    expect((await pdf(FIRST)).status).toBe(200)
    expect((await pdf(SECOND)).status).toBe(200)
    expect(printed.map((item) => [item.snapshot.answers, item.word])).toEqual([
      [{ tema: "Primera" }, "pinned"],
      [undefined, "current"],
    ])
  })

  it("prints the last revision of a finalized process with the Word it was sent with, not with a later one", async () => {
    syllabus = { ...syllabus, convocationState: "cerrado" }
    expect((await pdf()).status).toBe(200)
    expect(printed.map((item) => item.word)).toEqual(["pinned"])
  })

  it("serves the PDF stored when the revision was approved, without converting it again", async () => {
    syllabus = { ...syllabus, state: "aprobado" }
    history = [entry(APPROVED)]
    stored = { state: "ready", pdf: STORED }
    const response = await pdf()
    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toBe("application/pdf")
    expect(Buffer.from(await response.arrayBuffer())).toEqual(STORED)
    expect(asked).toEqual([FIRST])
    expect(printed).toEqual([])
    stored = { state: "preparing" }
    expect((await pdf()).status).toBe(200)
    expect(printed.map((item) => item.word)).toEqual(["pinned"])
  })

  it("forbids the PDF to a coordinator of another career, a teacher and the library, and answers unknown revisions like the review", async () => {
    world.assignments = [makeAssignment({ role: "coordinador", careerId: "c0000000-0000-4000-8000-000000000009" })]
    expect(await message(await pdf())).toEqual([403, EMPTY_403])
    world.assignments = [makeAssignment({ role: "docente", careerId: CAREER })]
    syllabus = { ...syllabus, currentTeacher: true, writtenByUser: true }
    expect((await pdf()).status).toBe(403)
    world.assignments = [makeAssignment({ role: "bibliotecario", careerId: null })]
    expect((await pdf()).status).toBe(403)
    expect(printed).toEqual([])
    world.assignments = [makeAssignment({ role: "coordinador", careerId: CAREER })]
    expect(await message(await pdf("70000000-0000-4000-8000-000000000099"))).toEqual([404, MISSING_RECORD])
    expect(await message(await pdf("x"))).toEqual([404, MISSING_RECORD])
  })

  it("says when the PDF could not be prepared or the revision has no document", async () => {
    const warned = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    expect(await message(await pdf(FIRST, { pdf: () => Promise.reject(new Error("sin servicio")) }))).toEqual([503, JSON.stringify({ message: "No se pudo preparar la vista previa" })])
    expect(warned).toHaveBeenCalledOnce()
    warned.mockRestore()
    shownSnapshot = snapshot
    expect(await message(await pdf())).toEqual([404, JSON.stringify({ message: "No hay documento guardado." })])
    expect(printed).toEqual([])
  })
})

describe("GET library/reviews/{revision}", () => {
  beforeEach(() => {
    world.assignments = [makeAssignment({ role: "bibliotecario", careerId: null })]
    history = [entry(APPROVED)]
  })

  it("waits for coordination before the librarian can sign or return the bibliography", async () => {
    history = [entry()]
    expect((await library()).json!.review).toMatchObject({ state: "pendiente", review_stage: "coordinacion", can_comment: false, can_verify: false, signing_statement: null })
  })

  it("shows the pending bibliography to the librarian with the comment reasons and the library signing statement", async () => {
    comments = [{ stage: "biblioteca", comment: "El ISBN es incorrecto.", commented_at: "2026-11-10T10:00:00+00:00", commented_by: "Bibliotecario", revision_number: 1 }]
    const { status, json } = await library()
    expect(status).toBe(200)
    const review = json!.review
    expect(Object.keys(review)).toEqual([
      "syllabus_id", "subject", "code", "faculty", "career", "period", "period_dates", "parallels", "teachers", "revision_number", "revision_id", "sent_at", "sent_by", "timeline",
      "state", "outcome", "syllabus_state", "estado_visible", "responsable", "pendiente_de_mi", "proceso_disponibilidad", "review_stage", "newer_submission", "responsible", "assigned_to_other", "can_comment", "can_verify", "decision_block", "signing_statement", "signatures",
      "verified_at", "verified_by", "approved_at", "approved_document", "presentation", "template_variables", "sections", "comments", "comment_reasons",
    ])
    expect(review).toMatchObject({
      syllabus_id: SYLLABUS,
      faculty: "Ciencias",
      career: "Software",
      parallels: ["A"],
      teachers: ["Ana Pérez"],
      revision_number: 1,
      revision_id: FIRST,
      sent_at: "2026-11-18T11:06:40+00:00",
      sent_by: "Ana Pérez",
      state: "pendiente",
      outcome: null,
      responsible: null,
      assigned_to_other: false,
      can_comment: true,
      can_verify: true,
      decision_block: null,
      signing_statement: `silabos-ueb|silabo:${SYLLABUS}|accion:aprobacion_biblioteca|huella:${"a".repeat(64)}`,
      verified_at: null,
      verified_by: null,
      approved_at: null,
      approved_document: null,
      syllabus_state: "en_revision",
      review_stage: "biblioteca",
      template_variables: { nombre_asignatura: "Biología" },
      comments: [{ comment: "El ISBN es incorrecto.", commented_at: "2026-11-10T10:00:00+00:00", commented_by: "Bibliotecario", revision_number: 1 }],
      comment_reasons: [
        { code: "libro_no_disponible", label: "El libro no está disponible en biblioteca" },
        { code: "codigo_incorrecto", label: "El código del libro es incorrecto" },
        { code: "isbn_incorrecto", label: "El ISBN es incorrecto" },
        { code: "edicion_desactualizada", label: "La edición está desactualizada" },
        { code: "datos_incompletos", label: "Los datos de la obra están incompletos" },
        { code: "otro", label: "Otro motivo" },
      ],
    })
    expect(review.sections).toHaveLength(1)
    expect(review.sections[0]).toMatchObject({ key: "bibliografia" })
  })

  it("gives the librarian every step of the syllabus, without names or comments", async () => {
    history = [
      entry({
        coordination: { at: "2026-11-19T10:00:00+00:00", reviewerId: "coord", reviewer: "Coordinadora" },
        approval: { at: "2026-11-19T10:00:00+00:00", approverId: "coord", approver: "Coordinadora" },
        library: { verifiedAt: "2026-11-20T12:00:00+00:00", verifier: "Bibliotecaria", inherited: false },
      }),
    ]
    expect((await library()).json!.review.timeline).toEqual([
      { kind: "biblioteca_verifico", at: "2026-11-20T12:00:00+00:00", revision_number: 1 },
      { kind: "aprobado", at: "2026-11-19T10:00:00+00:00", revision_number: 1 },
      { kind: "enviado", at: "2026-11-18T11:06:40+00:00", revision_number: 1 },
    ])
  })

  it("warns when another librarian handles it and closes it once verified", async () => {
    submission = { ...submission!, responsibleId: COORDINATOR }
    expect((await library()).json!.review).toMatchObject({ responsible: "Coordinadora", assigned_to_other: true, can_verify: true })
    submission = { ...submission!, state: "atendido", outcome: "firmado", verifiedAt: "2026-11-19T10:00:00+00:00", verifiedBy: "Bibliotecario" }
    history = [entry({ library: { verifiedAt: "2026-11-19T10:00:00+00:00", verifier: "Bibliotecario", inherited: false } })]
    expect((await library()).json!.review).toMatchObject({ state: "atendido", outcome: "firmado", assigned_to_other: false, can_verify: false, signing_statement: null, verified_by: "Bibliotecario" })
  })

  it("gives the librarian the whole signed document only once coordination approves the syllabus", async () => {
    submission = { ...submission!, state: "atendido", outcome: "firmado", verifiedAt: "2026-11-19T10:00:00+00:00", verifiedBy: "Bibliotecario" }
    expect((await library()).json!.review).toMatchObject({ syllabus_state: "en_revision", approved_at: null, approved_document: null })

    syllabus = { ...syllabus, state: "aprobado" }
    approvedRevisions = [{ id: SECOND, number: 2, submittedAt: 1_795_000_000, submittedBy: "Ana Pérez", approval: { approver: "Coordinadora", at: 1_795_100_000 }, verified: true, versionOrigin: 1, correctionRequested: false, fingerprint: "b".repeat(64) }]
    const review = (await library()).json!.review
    expect(review.syllabus_state).toBe("aprobado")
    expect(review.approved_at).toBe("2026-11-19T14:53:20+00:00")
    expect(review.approved_document.revision_id).toBe(SECOND)
    expect(review.approved_document.sections.map((section: { id: string }) => section.id)).toEqual(["datos", "bibliografia"])
    expect(review.sections).toHaveLength(1)
  })

  it("rejects other roles, invalid filters and revisions that never went to the library", async () => {
    expect((await library(FIRST, "?state=otro")).status).toBe(422)
    submission = null
    expect(await library()).toMatchObject({ status: 404, text: '{"message":""}' })
    world.assignments = [makeAssignment({ role: "coordinador", careerId: CAREER })]
    expect(await library()).toMatchObject({ status: 403, text: '{"message":"No tiene permiso para hacer esto."}' })
    expect(await library("70000000-0000-4000-8000-000000000099")).toMatchObject({ status: 404, text: MISSING_RECORD })
  })
})
