// @vitest-environment node
import JSZip from "jszip"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { StorageWriter } from "../http/storageWriter"
import { signJwt } from "./onlyoffice"
import { onlyofficeDocument, type StoredDocumentDeps } from "./templateEditorRoutes"
import { goldenTemplate, TEMPLATE_ID } from "./testing"

const SECRET = "clave-de-onlyoffice"
const NOW = 1_800_000_000
const ROOM = " ".repeat(4)
const WORD = `xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"`
const DOCUMENT = { id: "01a1c5ba-10b4-7129-925f-c28a94893301", disk: "private", path: `plantillas/${TEMPLATE_ID}/documento.docx` }

const page = (...controls: string[]) => `<?xml version="1.0" encoding="UTF-8"?><w:document ${WORD}><w:body><w:p>${controls.join("")}</w:p></w:body></w:document>`
const control = (alias: string, clave: string, text: string) =>
  `<w:sdt><w:sdtPr><w:alias w:val="${alias}"/><w:tag w:val="${JSON.stringify({ clave }).replace(/"/g, "&quot;")}"/></w:sdtPr><w:sdtContent><w:r><w:rPr><w:b/></w:rPr><w:t>${text}</w:t></w:r></w:sdtContent></w:sdt>`

function storageOf(bytes: Buffer): StorageWriter {
  const unused = () => Promise.reject(new Error("unused"))
  return { root: "", path: (_disk, relative) => relative, put: unused, get: async () => bytes, exists: async () => true, size: unused, delete: unused, deleteDirectory: unused }
}

async function served(controls: string[], variables: Record<string, { label: string; source: string }>): Promise<string> {
  const zip = new JSZip()
  zip.file("word/document.xml", page(...controls))
  const template = goldenTemplate()
  const deps: StoredDocumentDeps = {
    now: () => NOW,
    forms: { parts: async () => ({ formulario: { secciones: [] }, documento: DOCUMENT }), transaction: () => Promise.reject(new Error("unused")) },
    storage: storageOf(await zip.generateAsync({ type: "nodebuffer" })),
    sheets: { get: async () => null, put: async () => undefined },
    templates: { template: async () => ({ ...template, definition: { ...template.definition, variables } }) },
  }
  const token = signJwt({ uso: "documento", plantilla: TEMPLATE_ID, exp: NOW + 600 }, SECRET)
  const response = await onlyofficeDocument(new Request(`http://api:8000/api/v1/onlyoffice/documento?token=${token}`), deps)
  expect(response.status).toBe(200)
  return (await JSZip.loadAsync(Buffer.from(await response.arrayBuffer()))).file("word/document.xml")!.async("string")
}

beforeEach(() => {
  vi.stubEnv("ONLYOFFICE_JWT_SECRET", SECRET)
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe("onlyofficeDocument", () => {
  it("names each system data field of the sheet with its current name, in its alias and its text, keeping its look", async () => {
    const sheet = await served(
      [
        control("Fecha de aprobación de coordinación", "sistema:fecha_revision", "Fecha de aprobación de coordinación"),
        control("", "sistema:fecha_verificacion", "Fecha").replace(/<w:alias [^>]*\/>/, ""),
      ],
      {
        fecha_revision: { label: "Fecha de revisión de coordinación", source: "approval.approved_on" },
        fecha_verificacion: { label: "Fecha de verificación de biblioteca", source: "approval.verified_on" },
      },
    )

    expect(sheet).toBe(
      page(
        control("Fecha de revisión de coordinación", "sistema:fecha_revision", `${ROOM}Fecha de revisión de coordinación`),
        control("Fecha de verificación de biblioteca", "sistema:fecha_verificacion", `${ROOM}Fecha de verificación de biblioteca`),
      ),
    )
  })

  it("keeps the alias and the text of a form field and of a system data field the template does not have", async () => {
    const sheet = await served(
      [control("Descripción vieja", "formulario:descripcion", "Descripción vieja"), control("Dato viejo", "sistema:no_existe", "Dato viejo")],
      { descripcion: { label: "Descripción", source: "identification.descripcion" } },
    )

    expect(sheet).toBe(page(control("Descripción vieja", "formulario:descripcion", `${ROOM}Descripción vieja`), control("Dato viejo", "sistema:no_existe", `${ROOM}Dato viejo`)))
  })

  it("keeps showing an X with its alias in a system field that marks an option", async () => {
    const sheet = await served(
      [control("Marca vieja", "sistema:marca_unidad_basica", "Marca vieja")],
      { marca_unidad_basica: { label: "Marca de unidad básica", source: "identification.unidad_organizacion" } },
    )

    expect(sheet).toBe(page(control("Marca vieja", "sistema:marca_unidad_basica", "X")))
  })
})
