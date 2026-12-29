// @vitest-environment node
import { createHash } from "node:crypto"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import JSZip from "jszip"
import { PDFDocument } from "pdf-lib"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { Prisma } from "../../generated/prisma/client"
import { storageWriter } from "../http/storageWriter"
import { fakeDb } from "../shared/testing"
import { exportJobDepsOn, exportJobStoreOn, exportJobTxOn, exportRequestTxOn, snapshotPdfOn } from "./syllabusExportStore"
import type { DocumentRenderInput } from "./syllabusRenderer"

const ID = "0195e7a0-0000-7000-8000-000000000001"
const compact = (query: Prisma.Sql) => query.text.replace(/\s+/g, " ")

describe("export request locks", () => {
  it("locks the syllabus row, then the revision row, and dispatches only after commit", async () => {
    const { db, queries } = fakeDb((query) => (query.text.includes('from "revisiones_silabo"') ? [{ syllabusId: ID, number: 2 }] : [{ silabo_id: ID }]))
    const callbacks: Array<() => unknown> = []
    const dispatched: string[] = []
    const tx = exportRequestTxOn(db, (callback) => void callbacks.push(callback), (id) => dispatched.push(id))
    expect(await tx.lockSyllabus(ID)).toBe(true)
    expect(await tx.lockRevision(ID)).toEqual({ syllabusId: ID, number: 2 })
    expect(compact(queries[0])).toMatch(/limit 1 for update of "silabos"$/)
    expect(compact(queries[1])).toMatch(/limit 1 for update of "revisiones_silabo"$/)
    tx.dispatchExport(ID)
    expect(dispatched).toEqual([])
    for (const callback of callbacks) await callback()
    expect(dispatched).toEqual([ID])
  })
})

describe("export job locks", () => {
  it("locks the artifact row for update before reading its owner", async () => {
    const { db, queries } = fakeDb((query) => (query.text.includes("for update") ? [{ state: "pendiente" }] : [{ syllabusId: ID, number: 3 }]))
    const tx = exportJobTxOn(db, () => undefined, 1767225600)
    expect(await tx.lockArtifact(ID)).toEqual({ state: "pendiente", syllabusId: ID, revisionNumber: 3 })
    expect(compact(queries[0])).toMatch(/from "exportaciones_silabo" where "exportaciones_silabo"\."exportacion_silabo_id" = \$1::uuid limit 1 for update$/)
    expect(compact(queries[1])).not.toMatch(/for update/)
  })

  it("holds the syllabus while it checks that it is still approved, before the artifact", async () => {
    const { db, queries } = fakeDb(() => [{ approved: false }])
    const tx = exportJobTxOn(db, () => undefined, 1767225600)
    expect(await tx.stillApproved(ID)).toBe(false)
    expect(compact(queries[0])).toMatch(/^select silabos\.estado_silabo = 'aprobado' as approved from silabos .* where exportacion\.exportacion_silabo_id = \$1::uuid for share of silabos$/)
    expect(await exportJobTxOn(fakeDb(() => []).db, () => undefined, 1767225600).stillApproved(ID)).toBe(false)
  })

  it("stores the PDF under the id of its export, and looks for it by that id", async () => {
    const { db, queries } = fakeDb((query) => (query.text.includes("insert into") ? [{ id: ID, mime: "application/pdf", size: 5n, fingerprint: "ab  " }] : []))
    const store = exportJobStoreOn(db)
    expect(await store.storedObject(ID)).toBeNull()
    expect(await store.pathTaken("private", "exports/a.pdf")).toBe(false)
    const created = await store.createObject({
      id: ID,
      disk: "private",
      path: "exports/a.pdf",
      name: "a.pdf",
      mime: "application/pdf",
      size: 5,
      fingerprint: "ab",
      classification: "syllabus_export",
      ownerId: ID,
      storedAt: 1767225600,
    })
    expect(created).toEqual({ id: ID, mime: "application/pdf", size: 5, fingerprint: "ab" })
    expect(compact(queries[0])).toMatch(/where "archivos"\."archivo_id" = \$1::uuid limit 1$/)
    expect(compact(queries[2])).toMatch(/^insert into "archivos" .* returning /)
    expect(compact(queries[2])).not.toContain("on conflict")
  })
})

describe("export rendering", () => {
  const input: DocumentRenderInput = {
    subject: "Redes",
    subjectCode: "SW-1",
    academicPeriod: "2026",
    revisionNumber: 1,
    revisionFingerprint: "x",
    generatedAt: "2026-12-10T10:00:00-05:00",
    locale: "es-EC",
    snapshot: { sections: [], word_document: { id: ID, sha256: "0".repeat(64) } },
  }
  const convert = vi.fn()
  let root: string

  const renderWith = (rows: unknown[]) => {
    const { db } = fakeDb((query) => (query.text.includes("from archivos") ? rows : []))
    return exportJobDepsOn(db, (work) => work(db)).render(input)
  }

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), "silabos-export-"))
    vi.stubEnv("STORAGE_PATH", root)
    vi.stubEnv("COLLABORA_URL", "http://collabora:9980")
    vi.stubGlobal("fetch", convert)
    convert.mockReset()
  })

  afterEach(async () => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    await rm(root, { recursive: true, force: true })
  })

  it("fails without a converter", async () => {
    vi.stubEnv("COLLABORA_URL", "")
    await expect(renderWith([])).rejects.toThrow("Falta configurar el servicio que convierte el documento a PDF.")
  })
})

describe("the Word document of the template that a PDF prints", () => {
  const CURRENT = "0195e7a0-0000-7000-8000-000000000002"
  const PDF = Buffer.from("%PDF-1.7\nsílabo\n%%EOF\n")
  const docx = async (text: string): Promise<Buffer> => {
    const zip = new JSZip()
    zip.file("[Content_Types].xml", "<Types/>")
    zip.file("_rels/.rels", "<Relationships/>")
    zip.file("word/document.xml", `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:body></w:document>`)
    return zip.generateAsync({ type: "nodebuffer" })
  }
  const sha = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex")
  const convert = vi.fn()
  let root: string
  let sentBytes: Buffer
  let currentBytes: Buffer
  let printed: string[]

  const word = (id: string, bytes: Buffer, file: string) => ({ id, sha256: `${sha(bytes)}  `, disk: "private", path: `plantillas/${file}` })
  const dbWith = ({ sent, current }: { sent: boolean; current: boolean }) =>
    fakeDb((query) => {
      if (query.text.includes("from plantilla_silabo")) return current ? [word(CURRENT, currentBytes, "actual.docx")] : []
      if (query.text.includes("from archivos")) return sent ? [word(ID, sentBytes, "enviado.docx")] : []
      return []
    }).db
  const snapshot = (sha256 = sha(sentBytes)) => ({ sections: [], word_document: { id: ID, sha256 } })
  const input = (sha256?: string): DocumentRenderInput => ({
    subject: "Redes",
    subjectCode: "SW-1",
    academicPeriod: "2026",
    revisionNumber: 1,
    revisionFingerprint: "x",
    generatedAt: "2026-12-10T10:00:00-05:00",
    locale: "es-EC",
    snapshot: snapshot(sha256),
  })

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), "silabos-word-"))
    vi.stubEnv("STORAGE_PATH", root)
    vi.stubEnv("COLLABORA_URL", "http://collabora:9980")
    vi.stubGlobal("fetch", convert)
    printed = []
    convert.mockReset()
    convert.mockImplementation(async (_url: string, init: RequestInit) => {
      const file = (init.body as FormData).get("data") as Blob
      const xml = await (await JSZip.loadAsync(Buffer.from(await file.arrayBuffer()))).file("word/document.xml")!.async("string")
      printed.push(xml.replace(/<[^>]+>/g, ""))
      return new Response(new Uint8Array(PDF))
    })
    sentBytes = await docx("Formato enviado")
    currentBytes = await docx("Formato actual")
    await storageWriter().put("private", "plantillas/actual.docx", currentBytes)
  })

  afterEach(async () => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    await rm(root, { recursive: true, force: true })
  })

  it.each([
    ["is no longer registered", { sent: false, current: true }],
    ["is no longer in the storage", { sent: true, current: true }],
  ])("uses the current Word document of the template when the one it was sent with %s", async (_case, rows) => {
    await exportJobDepsOn(dbWith(rows), (work) => work(dbWith(rows))).render(input())
    await snapshotPdfOn(dbWith(rows))(snapshot())
    expect(printed).toEqual(["Formato actual", "Formato actual"])
  })

  it.each([
    ["the subject of what was signed", { scheduled_subject: { period: "2026" }, subject: { name: "Cálculo I" } }, "Sílabo Cálculo I"],
    ["the subject of the syllabus when the academic data is missing", undefined, "Sílabo Redes"],
  ])("titles the official PDF with %s and signs it as the university", async (_case, context, title) => {
    await storageWriter().put("private", "plantillas/enviado.docx", sentBytes)
    const blank = await PDFDocument.create()
    blank.addPage()
    const bytes = await blank.save()
    convert.mockImplementation(async () => new Response(new Uint8Array(bytes)))
    const db = dbWith({ sent: true, current: true })
    const { pdf } = await exportJobDepsOn(db, (work) => work(db)).render({ ...input(), snapshot: { ...snapshot(), ...(context ? { academic_context: context } : {}) } })
    const read = await PDFDocument.load(pdf.bytes, { updateMetadata: false })
    expect([read.getTitle(), read.getAuthor()]).toEqual([title, "Universidad Estatal de Bolívar"])
  })

  it("uses the current Word document of the template when asked, even though the one it was sent with exists", async () => {
    await storageWriter().put("private", "plantillas/enviado.docx", sentBytes)
    expect(await snapshotPdfOn(dbWith({ sent: true, current: true }))(snapshot(), "current")).toEqual(PDF)
    expect(printed).toEqual(["Formato actual"])
  })

  it("prints the Word document it was sent with while it exists, and refuses it when it is not the one that was sent", async () => {
    await storageWriter().put("private", "plantillas/enviado.docx", sentBytes)
    const db = dbWith({ sent: true, current: true })
    await exportJobDepsOn(db, (work) => work(db)).render(input())
    await snapshotPdfOn(db)(snapshot())
    expect(printed).toEqual(["Formato enviado", "Formato enviado"])
    await expect(exportJobDepsOn(db, (work) => work(db)).render(input("0".repeat(64)))).rejects.toThrow("El documento de la plantilla no es el que se envió.")
    expect(convert).toHaveBeenCalledTimes(2)
  })

  it.each([
    ["is no longer registered", { sent: false, current: false }, "No se encontró el documento de la plantilla."],
    ["is no longer in the storage", { sent: true, current: false }, "No se pudo leer el documento de la plantilla."],
  ])("fails as before when the one it was sent with %s and the template has no document", async (_case, rows, message) => {
    await expect(snapshotPdfOn(dbWith(rows))(snapshot())).rejects.toThrow(message)
    await expect(snapshotPdfOn(dbWith(rows))(snapshot(), "current")).rejects.toThrow(message)
    expect(convert).not.toHaveBeenCalled()
  })
})
