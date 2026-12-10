// @vitest-environment node
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { Prisma } from "../../generated/prisma/client"
import { fakeDb } from "../shared/testing"
import { exportJobDepsOn, exportJobStoreOn, exportJobTxOn, exportRequestTxOn } from "./syllabusExportStore"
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

  it("creates a stored object once and falls back to the existing row on conflict", async () => {
    const { db, queries } = fakeDb((query) => (query.text.includes("insert into") ? [] : queries.length > 2 ? [{ id: ID, mime: "application/pdf", size: 5n, fingerprint: "ab  " }] : []))
    const created = await exportJobStoreOn(db).firstOrCreateObject({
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
    expect(compact(queries[1])).toMatch(/on conflict \("disco", "ruta_archivo"\) do nothing returning /)
    expect(queries).toHaveLength(3)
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
    vi.stubEnv("GOTENBERG_URL", "http://gotenberg:3000")
    vi.stubGlobal("fetch", convert)
    convert.mockReset()
  })

  afterEach(async () => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    await rm(root, { recursive: true, force: true })
  })

  it.each([
    ["is no longer registered", [], "No se encontró el documento de la plantilla."],
    ["is not in the storage", [{ disk: "private", path: "plantilla/no-esta.docx" }], "No se pudo leer el documento de la plantilla."],
  ])("fails when the document of the template %s", async (_case, rows, message) => {
    await expect(renderWith(rows)).rejects.toThrow(message)
    expect(convert).not.toHaveBeenCalled()
  })

  it("fails without Gotenberg", async () => {
    vi.stubEnv("GOTENBERG_URL", "")
    await expect(renderWith([])).rejects.toThrow("Falta configurar el servicio que convierte el documento a PDF.")
  })
})
