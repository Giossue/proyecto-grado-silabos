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
  ({ id: "50000000-0000-4000-8000-000000000001", state: "borrador", careerId: CAREER, convocationState: "en_curso", processState: "en_curso", dueOn: "2026-12-31", currentTeacher: true, writtenByUser: true, context: {}, ...overrides }) as DetailSyllabus
const deps = (overrides: Partial<SyllabusPdfDeps> = {}): SyllabusPdfDeps => ({
  store: {
    revisions: async () => revisions,
    revisionSnapshot: async () => sent,
    signedFacts: async () => ({ coordination: null, verification: null }),
    signatures: async () => [],
  },
  draft: async () => drafted,
  pdf: async (snapshot) => (printed.push(snapshot), PDF),
  approvedPdf: async () => null,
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
    expect(printed[0]!.template_variables).toEqual({})
  })

  it("lleva el QR de las firmas ya hechas, en el lugar de su variable", async () => {
    revisions = [{ id: "70000000-0000-4000-8000-000000000001", number: 1, submittedAt: 1795000000, approval: null } as DetailRevision]
    const images: (Record<string, Buffer> | undefined)[] = []
    const signed = { role: "coordinacion", name: "María", signedAt: 1795000000, certificateName: "MARIA", serial: "0A", issuer: "CN=X", code: "f7cfd16126b540fca467" }
    const pdf: SyllabusPdfDeps["pdf"] = async (_snapshot, _word, given) => (images.push(given), PDF)
    await teacherSyllabusPdfFor(session(), syllabus({ state: "en_revision" }), deps({ pdf, store: { ...deps().store, signatures: async () => [signed] } }))
    await teacherSyllabusPdfFor(session(), syllabus({ state: "en_revision" }), deps({ pdf }))
    expect(Object.keys(images[0] ?? {})).toEqual(["firma_coordinador"])
    expect(images[0]?.firma_coordinador.subarray(1, 4).toString()).toBe("PNG")
    expect(images[1]).toEqual({})
  })

  it("de un sílabo en revisión con su proceso abierto usa el Word actual de la plantilla; los demás, también los de un proceso finalizado, el que lleva su documento", async () => {
    const words: string[] = []
    const pdf: SyllabusPdfDeps["pdf"] = async (snapshot, word) => (printed.push(snapshot), words.push(word), PDF)
    revisions = [{ id: "70000000-0000-4000-8000-000000000001", number: 1, submittedAt: 1795000000, approval: null } as DetailRevision]
    expect((await teacherSyllabusPdfFor(session(), syllabus({ state: "en_revision" }), deps({ pdf }))).status).toBe(200)
    await teacherSyllabusPdfFor(session(), syllabus({ state: "aprobado" }), deps({ pdf }))
    await teacherSyllabusPdfFor(session(), syllabus({ state: "borrador" }), deps({ pdf }))
    await teacherSyllabusPdfFor(session(), syllabus({ state: "correccion_solicitada", convocationState: "cerrado", context: { closed_document: { word_document: WORD } } }), deps({ pdf }))
    await teacherSyllabusPdfFor(session(), syllabus({ state: "en_revision", convocationState: "cerrado" }), deps({ pdf }))
    expect(words).toEqual(["current", "pinned", "pinned", "pinned", "pinned"])
    expect(printed[0]!.answers).toEqual(sent.answers)
  })

  it("con el proceso cerrado imprime el documento que quedó guardado", async () => {
    const closed = { word_document: WORD, answers: { tema: "Al cierre" } }
    await teacherSyllabusPdfFor(session(), syllabus({ convocationState: "cerrado", context: { closed_document: closed } }), deps())
    expect(printed).toEqual([closed])
  })

  describe("de un sílabo aprobado", () => {
    const STORED = Buffer.from("%PDF-1.7\nguardado al aprobar\n%%EOF\n")
    const approved = () => {
      revisions = [{ id: "70000000-0000-4000-8000-000000000001", number: 1, submittedAt: 1795000000, approval: null } as DetailRevision]
      return syllabus({ state: "aprobado" })
    }

    it("entrega el PDF que se guardó al aprobar, sin volver a armarlo", async () => {
      const asked: string[] = []
      const response = await teacherSyllabusPdfFor(session(), approved(), deps({ approvedPdf: async (revisionId) => (asked.push(revisionId), { state: "ready", pdf: STORED }) }))
      expect(response.status).toBe(200)
      expect(response.headers.get("content-type")).toBe("application/pdf")
      expect(Buffer.from(await response.arrayBuffer())).toEqual(STORED)
      expect(asked).toEqual(["70000000-0000-4000-8000-000000000001"])
      expect(printed).toEqual([])
    })

    it("avisa que el PDF se está preparando mientras el trabajo no termina", async () => {
      expect(await message(await teacherSyllabusPdfFor(session(), approved(), deps({ approvedPdf: async () => ({ state: "preparing" }) })))).toEqual([
        409,
        "El PDF del sílabo aprobado se está preparando. Inténtelo de nuevo en un momento.",
      ])
      expect(printed).toEqual([])
    })

    it("si no hay PDF guardado lo arma como antes", async () => {
      const response = await teacherSyllabusPdfFor(session(), approved(), deps())
      expect(response.status).toBe(200)
      expect(Buffer.from(await response.arrayBuffer())).toEqual(PDF)
      expect(printed).toHaveLength(1)
    })

    it("no consulta PDF guardados en sílabos que no están aprobados", async () => {
      let asked = 0
      await teacherSyllabusPdfFor(session(), syllabus({ state: "en_revision" }), deps({ approvedPdf: async () => (asked++, { state: "ready", pdf: STORED }) }))
      expect(asked).toBe(0)
    })
  })

  it("no la muestra a quien no puede ver el sílabo", async () => {
    expect((await teacherSyllabusPdfFor(session("c0000000-0000-4000-8000-000000000002"), syllabus(), deps())).status).toBe(403)
    expect(printed).toEqual([])
  })

  it("dice si la plantilla no tiene documento o si el PDF no se pudo preparar", async () => {
    const warned = vi.spyOn(console, "warn").mockImplementation(() => undefined)
    drafted = { answers: {} }
    expect(await message(await teacherSyllabusPdfFor(session(), syllabus(), deps()))).toEqual([404, "No hay documento guardado."])
    drafted = { word_document: WORD }
    expect(await message(await teacherSyllabusPdfFor(session(), syllabus(), deps({ pdf: () => Promise.reject(new Error("sin servicio")) })))).toEqual([503, "No se pudo preparar la vista previa"])
    expect(warned).toHaveBeenCalledOnce()
    expect((await teacherSyllabusPdfFor(session(), syllabus(), deps({ draft: async () => failModelNotFound(MODELS.template) }))).status).toBe(404)
    warned.mockRestore()
  })
})
