import { randomUUID } from "node:crypto"
import { readFile } from "node:fs/promises"
import { tableNotes, type TableNotes } from "@silabos/shared/lib/sheetNotices"
import { cellKinds, type SheetKind } from "@silabos/shared/lib/sheetTable"
import { isUuid } from "../academic/structure"
import type { AppSession } from "../auth/types"
import { convertFile, converterEnabled, converterSettings } from "../documents/pdfConverter"
import { MODELS } from "../http/models"
import { apiJson, jsonError } from "../http/responses"
import { modelNotFound } from "../http/router"
import { validateSchema } from "../http/schemaValidation"
import { publicPath } from "../http/storage"
import type { ProfileRepository } from "../identity/session"
import { frontendUrl } from "../mail/config"
import type { TemplateStore } from "../shared/templateStore"
import { storedForm } from "./formTemplate"
import { onlyofficeSettings, signJwt, verifyJwt } from "./onlyoffice"
import { phpString } from "./phpValues"
import { keepSheetBase, openedGrids } from "./sheetBaseStore"
import { draftGrids, tableGrids, withTableAligns, type TableGrids } from "./tableAlignmentDocx"
import { inSpanishOfSpain, withFieldsShown, withNotices, withoutFields } from "./templateDocx"
import { DOCUMENT_HEADERS, DOCUMENT_NAME, docxResponse, jsonInput, NO_DOCUMENT, pdfResponse, storedDocument, templateFormBody, type TemplateDocumentDeps } from "./templateFormRoutes"
import { variableCatalog, type SyllabusTemplate } from "./templatePresentation"

export const EDITOR_UNAVAILABLE = "El editor de Word no está disponible"
export const INVALID_DOCUMENT_LINK = "El enlace del documento no es válido o ya venció."
export const PREVIEW_FAILED = "No se pudo preparar la vista previa"

const EDITOR_SCRIPT = "/onlyoffice/web-apps/apps/api/documents/api.js"
const FIELDS_PLUGIN = "asc.{9D4A2B7E-6C31-4F58-8E0B-5A7C1D2E3F40}"
const BLANK_DOCUMENT = "plantilla/documento-a4.docx"
const DOCUMENT_USE = "documento"
const DOCUMENT_SECONDS = 600
const PDF_NAME = "documento-plantilla.pdf"

export type DocumentEditorDeps = Pick<TemplateDocumentDeps, "now" | "forms" | "sheets"> & { profiles: ProfileRepository }

export type StoredDocumentDeps = Pick<TemplateDocumentDeps, "forms" | "storage" | "now" | "sheets"> & { templates: TemplateStore }

async function sheetData(templates: TemplateStore, grids: TableGrids): Promise<{ names: Map<string, string>; notices: Map<string, TableNotes>; kinds: Map<string, SheetKind> }> {
  const template = await templates.template()
  const names = new Map(template === null ? [] : variableCatalog(template.definition).map(({ key, label }): [string, string] => [key, phpString(label) || key]))
  const kinds = new Map(Object.entries(grids).flatMap(([question, grid]) => Object.entries(cellKinds(question, grid))))
  return { names, kinds, notices: template?.form === undefined ? new Map() : tableNotes(template.form, grids, Object.fromEntries(names)) }
}

export async function templateDocumentEditorOf(session: AppSession, template: SyllabusTemplate, deps: DocumentEditorDeps, draft: TableGrids | null = null): Promise<Response> {
  const { secret, documentUrl } = onlyofficeSettings()
  if (secret === "") return jsonError(503, EDITOR_UNAVAILABLE)
  const key = randomUUID()
  const parts = await deps.forms.parts(template.id)
  const cuadriculas = draft ?? tableGrids(storedForm(parts?.formulario))
  await keepSheetBase(deps.sheets, key, { plantilla: template.id, cuadriculas, documento: parts?.documento?.id ?? null })
  const profile = await deps.profiles.find(session.user.id)
  const access = signJwt({ uso: DOCUMENT_USE, plantilla: template.id, hoja: key, exp: deps.now() + DOCUMENT_SECONDS }, secret)
  const configuracion = {
    documentType: "word",
    document: {
      title: "Plantilla del sílabo.docx",
      fileType: "docx",
      key,
      url: `${documentUrl}/api/v1/onlyoffice/documento?token=${access}`,
      permissions: { edit: true, download: true, print: false, comment: false, chat: false, review: false },
    },
    editorConfig: {
      mode: "edit",
      lang: "es",
      region: "es-ES",
      user: { id: session.user.id, name: profile?.name ?? "" },
      customization: { unit: "cm", compactHeader: true, autosave: false, comments: false, feedback: false, help: false, uiTheme: "theme-ueb" },
      plugins: { autostart: [FIELDS_PLUGIN], pluginsData: [`${frontendUrl().replace(/(?<!\/)\/+$/, "")}/onlyoffice-campos/config.json`] },
    },
  }
  const response = apiJson({ script: EDITOR_SCRIPT, configuracion: { ...configuracion, token: signJwt(configuracion, secret) } })
  response.headers.set("Cache-Control", DOCUMENT_HEADERS["Cache-Control"])
  return response
}

async function openedDraft(request: Request): Promise<TableGrids | null> {
  const input = await jsonInput(request)
  const { data } = await validateSchema(templateFormBody, input)
  if (data !== null) return tableGrids(data.formulario)
  const grids = draftGrids(input.formulario)
  return Object.keys(grids).length > 0 ? grids : null
}

export async function draftDocumentEditorOf(request: Request, session: AppSession, template: SyllabusTemplate, deps: DocumentEditorDeps): Promise<Response> {
  return templateDocumentEditorOf(session, template, deps, await openedDraft(request))
}

export async function onlyofficeDocument(request: Request, deps: StoredDocumentDeps): Promise<Response> {
  const { secret } = onlyofficeSettings()
  if (secret === "") return jsonError(503, EDITOR_UNAVAILABLE)
  const access = verifyJwt(new URL(request.url).searchParams.get("token") ?? "", secret, deps.now())
  const templateId = access?.uso === DOCUMENT_USE ? access.plantilla : null
  if (typeof templateId !== "string" || !isUuid(templateId)) return jsonError(403, INVALID_DOCUMENT_LINK)
  const parts = await deps.forms.parts(templateId)
  if (parts === null) return modelNotFound(MODELS.template, templateId)
  if (parts.documento === null) return docxResponse(await readFile(publicPath(BLANK_DOCUMENT)))
  const bytes = await storedDocument(parts.documento, deps.storage)
  if (bytes === null) return jsonError(404, NO_DOCUMENT)
  const grids = (await openedGrids(deps.sheets, access?.hoja, templateId)) ?? tableGrids(storedForm(parts.formulario))
  const { names, notices, kinds } = await sheetData(deps.templates, grids)
  return docxResponse(await withTableAligns(await inSpanishOfSpain(await withFieldsShown(await withNotices(bytes, notices), names, kinds)), grids))
}

async function pdfOf(docx: Buffer): Promise<Response> {
  const settings = converterSettings()
  if (!converterEnabled(settings)) return jsonError(503, PREVIEW_FAILED)
  let pdf: Buffer
  try {
    pdf = await convertFile(await withoutFields(docx), DOCUMENT_NAME, settings, undefined, "Formato de sílabo")
  } catch (error) {
    console.warn("No se pudo convertir a PDF el documento de la plantilla.", { error: error instanceof Error ? error.message : String(error) })
    return jsonError(503, PREVIEW_FAILED)
  }
  return pdfResponse(pdf, PDF_NAME)
}

export async function templateDocumentPdfOf(template: SyllabusTemplate, deps: Pick<TemplateDocumentDeps, "forms" | "storage">): Promise<Response> {
  const parts = await deps.forms.parts(template.id)
  if (parts === null) return modelNotFound(MODELS.template, template.id)
  const bytes = await storedDocument(parts.documento, deps.storage)
  return bytes === null ? jsonError(404, NO_DOCUMENT) : pdfOf(await withTableAligns(bytes, tableGrids(storedForm(parts.formulario))))
}
