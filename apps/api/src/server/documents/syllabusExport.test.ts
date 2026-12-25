// @vitest-environment node
import { createHash } from "node:crypto"
import { beforeEach, describe, expect, it, vi } from "vitest"
import golden from "../configuration/__fixtures__/template-golden.json"
import type { PhpRecord } from "../configuration/phpValues"
import { fakeNotificationTransaction, notificationWorld, recipient, type NotificationWorld } from "../notifications/testing"
import { jobOptions, uniqueJobId } from "../queue/job"
import type { SignatureRecord } from "../syllabus/snapshotDocuments"
import {
  ExportForbidden,
  ExportRejected,
  existingExport,
  failSyllabusExport,
  generateSyllabusExport,
  requestExport,
  type ExportJobDeps,
  type ExportRequestTx,
  type NewStoredObject,
  type StoredObjectRow,
} from "./syllabusExport"
import { createSyllabusExportJob } from "./syllabusExportJob"
import { renderSyllabusDocuments, type DocumentBundle, type DocumentRenderInput } from "./syllabusRenderer"

const NOW = 1_795_534_200
const SYLLABUS = "50000000-0000-4000-8000-000000000001"
const REVISION = "70000000-0000-4000-8000-000000000001"
const ARTIFACT = "e1000000-0000-4000-8000-000000000001"
const TEACHER = "a1000000-0000-4000-8000-000000000001"
const ADMIN = "ad000000-0000-4000-8000-000000000001"
const COORDINATOR = "c1000000-0000-4000-8000-000000000001"
const PATH = "silabos/2026-2/facultad/sw/biologia-a.pdf"
const PDF = Buffer.from("%PDF-1.7\nsílabo\n%%EOF\n")
const SECRET = "SECRET=/srv/private/documento.docx"

type Artifact = { state: string; objectId: string | null; completedAt: number | null }
type StoredObject = NewStoredObject

let notices: NotificationWorld
let artifacts: Map<string, Artifact>
let objects: StoredObject[]
let files: Map<string, Buffer>
let renders: DocumentRenderInput[]
let approval: { approver: string; at: number } | null
let facts: { coordination: { reviewer: string; at: number } | null; verification: { verifier: string; at: number } | null }
let signatures: SignatureRecord[]
let ids: number
let pdf: Buffer
let stillApproved: boolean

const snapshot: PhpRecord = { template_definition: golden.definition, template_variables: { nombre_asignatura: "Biología" }, sections: [] }

function objectRow(object: StoredObject): StoredObjectRow {
  return { id: object.id, name: object.name, mime: object.mime, size: object.size, fingerprint: object.fingerprint }
}

function deps(): ExportJobDeps {
  return {
    store: {
      subject: async (id) =>
        id === ARTIFACT
          ? {
              artifactId: ARTIFACT,
              requestedBy: TEACHER,
              requestedAt: "2026-11-24T15:00:00+00:00",
              syllabusId: SYLLABUS,
              subject: "Biología",
              code: "C2",
              period: "2026-2",
              career: "SW",
              parallel: "A",
              revision: { id: REVISION, number: 3, fingerprint: "f".repeat(64), submittedAt: NOW - 86_400 * 4 },
              snapshot,
            }
          : null,
      approval: async () => approval,
      signedFacts: async () => facts,
      signatures: async () => signatures,
      findObject: async (disk, path) => {
        const object = objects.find((item) => item.disk === disk && item.path === path)
        return object ? objectRow(object) : null
      },
      firstOrCreateObject: async (row) => {
        const existing = objects.find((item) => item.disk === row.disk && item.path === row.path)
        if (existing) return objectRow(existing)
        objects.push(row)
        return objectRow(row)
      },
    },
    async transaction(work) {
      const staged = new Map<string, Artifact>()
      const current = (id: string) => staged.get(id) ?? artifacts.get(id)
      const result = await fakeNotificationTransaction(notices, NOW, (notifications) =>
        work({
          notifications,
          stillApproved: async () => stillApproved,
          lockArtifact: async (id) => {
            const artifact = current(id)
            return artifact ? { state: artifact.state, syllabusId: SYLLABUS, revisionNumber: 3 } : null
          },
          markRunning: async (id) => void staged.set(id, { ...(current(id) as Artifact), state: "en_ejecucion" }),
          markFailed: async (id) => void staged.set(id, { ...(current(id) as Artifact), state: "fallido" }),
          complete: async (id, objectId, at) => void staged.set(id, { state: "completado", objectId, completedAt: at }),
          teachersFor: async () => [TEACHER],
          administrators: async () => [ADMIN],
        }),
      )
      for (const [id, artifact] of staged) artifacts.set(id, artifact)
      return result
    },
    render: async (input): Promise<DocumentBundle> => {
      renders.push(input)
      return {
        docx: { format: "docx", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", extension: "docx", bytes: await validDocx(), reproducible: true },
        pdf: { format: "pdf", mime: "application/pdf", extension: "pdf", bytes: pdf, reproducible: false },
      }
    },
    writeObject: async (_disk, path, bytes) => void files.set(path, bytes),
    now: () => NOW,
    newId: () => `0b000000-0000-4000-8000-${String(++ids).padStart(12, "0")}`,
  }
}

async function validDocx(content = ""): Promise<Buffer> {
  const { default: JSZip } = await import("jszip")
  const zip = new JSZip()
  for (const name of ["[Content_Types].xml", "_rels/.rels"]) zip.file(name, "<x/>")
  zip.file("word/document.xml", `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${content}</w:document>`)
  return zip.generateAsync({ type: "nodebuffer" })
}

beforeEach(() => {
  notices = notificationWorld({ users: [recipient(TEACHER), recipient(ADMIN)], subjects: new Map([[SYLLABUS, "Biología"]]) })
  artifacts = new Map([[ARTIFACT, { state: "pendiente", objectId: null, completedAt: null }]])
  objects = []
  files = new Map()
  renders = []
  approval = { approver: "María José Pérez López", at: NOW - 600 }
  facts = { coordination: { reviewer: "María José Pérez López", at: NOW - 600 }, verification: { verifier: "Rosa Elena Yánez Campos", at: NOW - 86_400 } }
  signatures = []
  ids = 0
  pdf = PDF
  stillApproved = true
})

describe("GenerateSyllabusExportJob", () => {
  it("is queued on «documentos» once per artifact with Laravel's retries, timeout and backoff", () => {
    const job = createSyllabusExportJob(deps)
    expect(job).toMatchObject({ name: "GenerateSyllabusExportJob", queue: "documentos", tries: 3, timeout: 120, backoff: [5, 30, 120], runsOnce: true })
    expect(uniqueJobId(job, { artifactId: ARTIFACT })).toBe(`GenerateSyllabusExportJob-${ARTIFACT}`)
    expect(jobOptions(job, { artifactId: ARTIFACT })).toMatchObject({ attempts: 3, jobId: `GenerateSyllabusExportJob-${ARTIFACT}` })
  })

  it("generates a consistent private PDF, completes the artifact and notifies the teacher", async () => {
    await generateSyllabusExport(ARTIFACT, deps())

    expect(files.get(PATH)).toEqual(PDF)
    expect(objects).toEqual([
      {
        id: "0b000000-0000-4000-8000-000000000001",
        disk: "private",
        path: PATH,
        name: "silabo-revision-3.pdf",
        mime: "application/pdf",
        size: PDF.length,
        fingerprint: createHash("sha256").update(PDF).digest("hex"),
        classification: "syllabus_export",
        ownerId: TEACHER,
        storedAt: NOW,
      },
    ])
    expect(artifacts.get(ARTIFACT)).toEqual({ state: "completado", objectId: "0b000000-0000-4000-8000-000000000001", completedAt: NOW })
    expect(notices.notifications).toEqual([expect.objectContaining({ userId: TEACHER, type: "silabo.aprobado", title: "Sílabo aprobado", message: "Biología. Ya puede descargar el PDF.", resourceType: "artefacto_exportacion", resourceId: ARTIFACT })])
    // No email of its own: the daily summary replaces it.
    expect(notices.mails).toEqual([])
    expect(renders[0]).toMatchObject({ subject: "Biología", subjectCode: "C2", academicPeriod: "2026-2", revisionNumber: 3, generatedAt: "2026-11-24T15:00:00+00:00", locale: "es-EC" })
  })

  it("signs coordination with the coordinator who reviewed, even when someone else approved", async () => {
    approval = { approver: "Lucía Biblioteca", at: NOW }
    facts = { coordination: { reviewer: "María José Pérez López", at: NOW - 86_400 * 3 }, verification: null }
    signatures = [
      { role: "coordinacion", name: "María", signedAt: NOW - 86_400 * 3, certificateName: "MARIA JOSE PEREZ LOPEZ", serial: "0A", issuer: "C=EC, CN=AUTORIDAD DE PRUEBA, O=X" },
    ]
    await generateSyllabusExport(ARTIFACT, deps())
    expect(renders[0].snapshot.template_variables).toEqual({
      nombre_asignatura: "Biología",
      nombre_coordinador: "María José Pérez López",
      fecha_revision: "21-11-2026",
      firma_coordinador: "\n\nFirmado electrónicamente por:\nMARIA JOSE PEREZ LOPEZ",
    })
  })

  it("puts the QR of each signature in the place of its variable in the Word document, and no extra page for them", async () => {
    signatures = [
      { code: "711c60db11304c1f8b1d", role: "coordinacion", name: "María", signedAt: NOW, certificateName: "MARIA", serial: "0A", issuer: "CN=X" },
      { code: "b2ffb4e27bd84ea9ba48", role: "docente", name: "Ana", signedAt: NOW, certificateName: "ANA", serial: "0B", issuer: "CN=X" },
      { role: "biblioteca", name: "Luz", signedAt: NOW, certificateName: "LUZ", serial: "0C", issuer: "CN=X" },
    ]
    await generateSyllabusExport(ARTIFACT, deps())

    expect(Object.keys(renders[0].images ?? {}).sort()).toEqual(["firma_coordinador", "firma_docente"])
    expect(renders[0].images?.firma_docente?.subarray(1, 4).toString()).toBe("PNG")
    expect(files.get(PATH)).toEqual(PDF)
  })

  it("runs again without a second object or a second notice", async () => {
    await generateSyllabusExport(ARTIFACT, deps())
    artifacts.set(ARTIFACT, { state: "en_ejecucion", objectId: null, completedAt: null })
    pdf = Buffer.from("%PDF-1.7\notro\n%%EOF\n")
    await generateSyllabusExport(ARTIFACT, deps())
    expect(objects).toHaveLength(1)
    expect(files.get(PATH)).toEqual(PDF)
    expect(notices.notifications).toHaveLength(1)
    expect(artifacts.get(ARTIFACT)?.state).toBe("completado")
  })

  it("leaves completed or missing artifacts alone", async () => {
    artifacts.set(ARTIFACT, { state: "completado", objectId: "x", completedAt: NOW - 10 })
    await generateSyllabusExport(ARTIFACT, deps())
    await generateSyllabusExport("e1000000-0000-4000-8000-000000000099", deps())
    expect(renders).toEqual([])
    expect(artifacts.get(ARTIFACT)).toEqual({ state: "completado", objectId: "x", completedAt: NOW - 10 })
  })

  it("fails while running when the revision is no longer approved", async () => {
    approval = null
    await expect(generateSyllabusExport(ARTIFACT, deps())).rejects.toThrow("La revisión dejó de estar aprobada.")
    expect(artifacts.get(ARTIFACT)?.state).toBe("en_ejecucion")
    expect(objects).toEqual([])
  })

  it("refuses an existing private object that does not match a reproducible document", async () => {
    objects.push({ id: "old", disk: "private", path: PATH, name: "silabo-revision-3.pdf", mime: "application/pdf", size: 1, fingerprint: "0", classification: "syllabus_export", ownerId: TEACHER, storedAt: 0 })
    const reproducible = deps()
    const render = reproducible.render
    reproducible.render = async (input) => {
      const bundle = await render(input)
      return { ...bundle, pdf: { ...bundle.pdf, reproducible: true } }
    }
    await expect(generateSyllabusExport(ARTIFACT, reproducible)).rejects.toThrow("El objeto privado existente no coincide con la exportación esperada.")
    expect(files.size).toBe(0)
  })

  it("keeps the official PDF of an earlier approval as history: a new approval of the same syllabus is saved as -2, and the syllabus previews are removed", async () => {
    objects.push({ id: "old", disk: "private", path: PATH, name: "silabo-revision-1.pdf", mime: "application/pdf", size: 1, fingerprint: "0", classification: "syllabus_export", ownerId: TEACHER, storedAt: 0 })
    const removed: string[] = []
    await generateSyllabusExport(ARTIFACT, { ...deps(), removePreviews: async (folder) => void removed.push(folder) })

    expect(objects.map((object) => [object.path, object.name])).toEqual([
      [PATH, "silabo-revision-1.pdf"],
      ["silabos/2026-2/facultad/sw/biologia-a-2.pdf", "silabo-revision-3.pdf"],
    ])
    expect([...files.keys()]).toEqual(["silabos/2026-2/facultad/sw/biologia-a-2.pdf"])
    expect(removed).toEqual(["vistas-previas/2026-2/facultad/sw/biologia-a"])
  })

  it("names the official PDF and the previews with the names of the syllabus academic data", async () => {
    const removed: string[] = []
    const named = deps()
    const subject = named.store.subject
    named.store.subject = async (id) => {
      const found = await subject(id)
      return found && { ...found, snapshot: { ...found.snapshot, academic_context: { career: { name: "Software", faculty: "Ciencias Administrativas" }, subject: { name: "Biología" }, parallel: { code: "A" }, scheduled_subject: { period: "ENERO-MAYO 2027" } } } }
    }
    await generateSyllabusExport(ARTIFACT, { ...named, removePreviews: async (folder) => void removed.push(folder) })

    expect([...files.keys()]).toEqual(["silabos/enero-mayo-2027/ciencias-administrativas/software/biologia-a.pdf"])
    expect(removed).toEqual(["vistas-previas/enero-mayo-2027/ciencias-administrativas/software/biologia-a"])
  })

  it("prints the Word document of the template that the revision holds", async () => {
    const bytes = await validDocx(`<w:body><w:p><w:sdt><w:sdtPr><w:tag w:val='{"clave":"sistema:nombre_asignatura"}'/></w:sdtPr><w:sdtContent/></w:sdt></w:p></w:body>`)
    const word = { id: "d0000000-0000-4000-8000-000000000001", sha256: createHash("sha256").update(bytes).digest("hex") }
    const converted: Buffer[] = []
    await generateSyllabusExport(ARTIFACT, {
      ...deps(),
      render: (input) =>
        renderSyllabusDocuments({ ...input, snapshot: { ...input.snapshot, word_document: word } }, async () => null, async (docx) => (converted.push(docx), PDF), async ({ sha256 }) => ({ bytes, sha256 })),
    })
    const { default: JSZip } = await import("jszip")
    expect(await (await JSZip.loadAsync(converted[0])).file("word/document.xml")!.async("string")).toContain("Biología")
    expect(files.get(PATH)).toEqual(PDF)
    expect(artifacts.get(ARTIFACT)?.state).toBe("completado")
  })

  it("fails, without another format, for a revision sent without the document of the template", async () => {
    const convert = vi.fn(async () => PDF)
    const failing: ExportJobDeps = { ...deps(), render: (input) => renderSyllabusDocuments(input, async () => null, convert, async ({ sha256 }) => ({ bytes: Buffer.alloc(0), sha256 })) }
    await expect(generateSyllabusExport(ARTIFACT, failing)).rejects.toThrow("sin el documento de la plantilla")
    expect(convert).not.toHaveBeenCalled()
    expect(objects).toEqual([])
    expect(files.size).toBe(0)
    await failSyllabusExport(ARTIFACT, failing)
    expect(artifacts.get(ARTIFACT)?.state).toBe("fallido")
    expect(notices.notifications).toEqual([expect.objectContaining({ userId: ADMIN, key: `flujo:documento.exportacion_fallida:${ARTIFACT}` })])
  })

  it("records a safe failure for administrators", async () => {
    artifacts.set(ARTIFACT, { state: "en_ejecucion", objectId: null, completedAt: null })
    await failSyllabusExport(ARTIFACT, deps())
    expect(artifacts.get(ARTIFACT)?.state).toBe("fallido")
    expect(notices.notifications).toEqual([
      expect.objectContaining({
        userId: ADMIN,
        key: `flujo:documento.exportacion_fallida:${ARTIFACT}`,
        title: "PDF no generado",
        message: "Biología. Revise el servicio de documentos.",
        resourceType: "artefacto_exportacion",
      }),
    ])
    expect(JSON.stringify(notices.notifications)).not.toContain(SECRET)
  })

  it("keeps the PDF of a syllabus that went back to draft meanwhile, without telling anyone it is approved", async () => {
    stillApproved = false
    await generateSyllabusExport(ARTIFACT, deps())
    expect(files.get(PATH)).toEqual(PDF)
    expect(artifacts.get(ARTIFACT)?.state).toBe("completado")
    expect(notices.notifications).toEqual([])
  })

  it("does not bother administrators with the PDF of a syllabus that is no longer approved", async () => {
    stillApproved = false
    artifacts.set(ARTIFACT, { state: "en_ejecucion", objectId: null, completedAt: null })
    await failSyllabusExport(ARTIFACT, deps())
    expect(artifacts.get(ARTIFACT)?.state).toBe("fallido")
    expect(notices.notifications).toEqual([])
  })

  it("does not fail a completed artifact", async () => {
    artifacts.set(ARTIFACT, { state: "completado", objectId: "x", completedAt: NOW })
    await failSyllabusExport(ARTIFACT, deps())
    expect(artifacts.get(ARTIFACT)?.state).toBe("completado")
    expect(notices.notifications).toEqual([])
  })
})

describe("RequestSyllabusExport", () => {
  type Row = { id: string; revisionId: string; key: string; requestedBy: string; requestedAt: number }
  let rows: Row[]
  let dispatched: string[]
  let approved: boolean
  let revisionSyllabus: string

  function tx(): ExportRequestTx {
    return {
      existingArtifact: async (revisionId, key) => {
        const row = rows.find((item) => item.revisionId === revisionId && item.key === key)
        return row ? { id: row.id, state: "pendiente", requestedBy: row.requestedBy } : null
      },
      lockSyllabus: async (id) => id === SYLLABUS,
      lockRevision: async (id) => (id === REVISION ? { syllabusId: revisionSyllabus, number: 3 } : null),
      approved: async () => approved,
      insertArtifact: async (row) => void rows.push(row),
      dispatchExport: (id) => void dispatched.push(id),
    }
  }
  const request = (key: string, actorId = TEACHER) => ({ revisionId: REVISION, syllabusId: SYLLABUS, key, actor: { id: actorId }, now: NOW, newId: () => ARTIFACT })
  const KEY = "9a5b0c3e-4f1d-4a2b-8c7d-6e5f4a3b2c1d"

  beforeEach(() => {
    rows = []
    dispatched = []
    approved = true
    revisionSyllabus = SYLLABUS
  })

  it("creates a pending artifact and dispatches the job", async () => {
    expect(await requestExport(tx(), request(KEY))).toEqual({ id: ARTIFACT, state: "pendiente", requestedBy: TEACHER })
    expect(rows).toEqual([{ id: ARTIFACT, revisionId: REVISION, key: KEY, requestedBy: TEACHER, requestedAt: NOW }])
    expect(dispatched).toEqual([ARTIFACT])
  })

  it("is idempotent for the same requester and forbidden for anyone else", async () => {
    await requestExport(tx(), request(KEY))
    expect(await requestExport(tx(), request(KEY))).toEqual({ id: ARTIFACT, state: "pendiente", requestedBy: TEACHER })
    expect(rows).toHaveLength(1)
    expect(dispatched).toHaveLength(1)
    await expect(existingExport(tx(), REVISION, KEY, COORDINATOR)).rejects.toBeInstanceOf(ExportForbidden)
  })

  it("only an approved revision of the same syllabus generates documents", async () => {
    approved = false
    await expect(requestExport(tx(), request(KEY))).rejects.toEqual(new ExportRejected({ revision: ["Solo una revisión aprobada puede generar documentos."] }))
    approved = true
    revisionSyllabus = "50000000-0000-4000-8000-000000000002"
    await expect(requestExport(tx(), request(KEY))).rejects.toEqual(new ExportRejected({ revision: ["La revisión no pertenece al expediente solicitado."] }))
    expect(rows).toEqual([])
  })
})
