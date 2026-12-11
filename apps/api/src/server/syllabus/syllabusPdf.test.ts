// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest"
import { makeAssignment, makeUser } from "../auth/testing"
import type { AppSession } from "../auth/types"
import type { PhpRecord } from "../configuration/phpValues"
import { failModelNotFound } from "../http/failures"
import { MODELS } from "../http/models"
import type { DetailRevision, DetailSyllabus } from "./syllabusDetail"
import { teacherSyllabusPdfFor, type SyllabusPdfDeps } from "./syllabusPdf"

const CAREER = "c0000000-0000-4000-8000-000000000001"
const WORD = { id: "d0000000-0000-4000-8000-000000000001", sha256: "f".repeat(64) }
const PDF = Buffer.from("%PDF-1.7\nsílabo\n%%EOF\n")

let printed: PhpRecord[]
let revisions: DetailRevision[]
let sent: PhpRecord
let drafted: PhpRecord

const session = (careerId = CAREER): AppSession => ({ user: makeUser(), activeRole: makeAssignment({ role: "docente", careerId }), eligibleRoles: [], session: {} }) as unknown as AppSession
const syllabus = (overrides: Partial<DetailSyllabus> = {}): DetailSyllabus =>
  ({ id: "50000000-0000-4000-8000-000000000001", state: "borrador", careerId: CAREER, convocationState: "abierto", processState: "abierto", dueOn: "2026-12-31", currentTeacher: true, writtenByUser: true, context: {}, ...overrides }) as DetailSyllabus
const deps = (overrides: Partial<SyllabusPdfDeps> = {}): SyllabusPdfDeps => ({
  store: {
    revisions: async () => revisions,
    revisionSnapshot: async () => sent,
    signedFacts: async () => ({ coordination: null, verification: null }),
    signatures: async () => [],
  },
  draft: async () => drafted,
  pdf: async (snapshot) => (printed.push(snapshot), PDF),
  ...overrides,
})

const message = async (response: Response) => [response.status, ((await response.json()) as { message: string }).message]

beforeEach(() => {
  printed = []
  revisions = []
  sent = { word_document: WORD, answers: { tema: "Lo enviado" }, template_variables: {} }
  drafted = { word_document: WORD, answers: { tema: "Lo que lleva escrito" } }
})

describe("la vista previa del docente", () => {
  it("es el PDF del documento de Admin con lo que lleva escrito", async () => {
    const response = await teacherSyllabusPdfFor(session(), syllabus(), deps())
    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toBe("application/pdf")
    expect(response.headers.get("cache-control")).toBe("no-store, private")
    expect(Buffer.from(await response.arrayBuffer())).toEqual(PDF)
    expect(printed).toEqual([drafted])
  })

  it("de un sílabo enviado imprime lo enviado, y de uno devuelto para corregir, el borrador", async () => {
    revisions = [{ id: "70000000-0000-4000-8000-000000000001", number: 1, submittedAt: 1795000000, approval: null } as DetailRevision]
    await teacherSyllabusPdfFor(session(), syllabus({ state: "en_revision" }), deps())
    await teacherSyllabusPdfFor(session(), syllabus({ state: "correccion_solicitada" }), deps())
    expect(printed.map((snapshot) => snapshot.answers)).toEqual([sent.answers, drafted.answers])
    expect(printed[0]!.template_variables).not.toEqual({})
  })

  it("con el proceso cerrado imprime el documento que quedó guardado", async () => {
    const closed = { word_document: WORD, answers: { tema: "Al cierre" } }
    await teacherSyllabusPdfFor(session(), syllabus({ convocationState: "cerrado", context: { closed_document: closed } }), deps())
    expect(printed).toEqual([closed])
  })

  it("no la muestra a quien no puede ver el sílabo", async () => {
    expect((await teacherSyllabusPdfFor(session("c0000000-0000-4000-8000-000000000002"), syllabus(), deps())).status).toBe(403)
    expect(printed).toEqual([])
  })

  it("dice si la plantilla no tiene documento o si el PDF no se pudo preparar", async () => {
    const warned = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    drafted = { answers: {} }
    expect(await message(await teacherSyllabusPdfFor(session(), syllabus(), deps()))).toEqual([404, "Todavía no hay documento."])
    drafted = { word_document: WORD }
    expect(await message(await teacherSyllabusPdfFor(session(), syllabus(), deps({ pdf: () => Promise.reject(new Error("sin servicio")) })))).toEqual([503, "No se pudo preparar la vista previa"])
    expect(warned).toHaveBeenCalledOnce()
    expect((await teacherSyllabusPdfFor(session(), syllabus(), deps({ draft: async () => failModelNotFound(MODELS.template) }))).status).toBe(404)
    warned.mockRestore()
  })
})
