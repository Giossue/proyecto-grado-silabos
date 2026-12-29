import { zipEntries, zipRead } from "../files/zip"
import { testsOfDatum } from "@silabos/shared/lib/conditions"
import { initialText } from "@silabos/shared/lib/formDocuments"
import { OPTION_SEPARATOR, sheetMarks } from "@silabos/shared/lib/sheetMarks"
import { cellKeys, splitCellKey } from "@silabos/shared/lib/sheetTable"
import { shownInCard } from "@silabos/shared/lib/teacherFormation"
import { formQuestions, questionCondition, templateFormSchema, type TemplateForm } from "@silabos/shared/schemas/templateForm"
import { createHash } from "node:crypto"
import { isDeepStrictEqual } from "node:util"
import { z } from "zod"
import type { AppSession } from "../auth/types"
import { clientExtension, multipartInput, type UploadedFile } from "../files/uploads"
import { cleanJson } from "../http/input"
import { MODELS } from "../http/models"
import { apiJson, jsonError, validationError } from "../http/responses"
import { modelNotFound } from "../http/router"
import { validateSchema } from "../http/schemaValidation"
import { storageWriter, type StorageWriter } from "../http/storageWriter"
import { answerErrors } from "../syllabus/teacherAnswers"
import { changedMeanwhile, editedVersion, replaces } from "../http/contentVersion"
import { formTemplate, formVersion } from "./formTemplate"
import { isRecord, phpString } from "./phpValues"
import { keepSheetBase, openedSheet, type SheetBaseStore } from "./sheetBaseStore"
import { drawnFormTables, sheetAlignChanges, tableGrids, withSheetAligns, type SheetAlignChanges, type TableGrids } from "./tableAlignmentDocx"
import { assertNoLinkedContent, docxFields, NOT_A_DOCX, withoutIconRoom, withoutNotices, type DocxField } from "./templateDocx"
import type { StoredTemplateDocument, TemplateFormStore } from "./templateFormStore"
import { conditionData, variableCatalog, type SyllabusTemplate } from "./templatePresentation"
import { teacherPreviewOf } from "./templateReads"
import { stampOf } from "../documents/slug"
import { bankImpact, lostTargets, OPTION_BANK_CONFIRM, OPTION_BANK_LOSES, type BankUse } from "../academic/optionBankImpact"
import { templateOptionTargets } from "../academic/optionBank"

export const templateFormBody = z.object({ formulario: templateFormSchema })

export const FORM_SAVED = "Formulario guardado."
const FORM_NAME = "El formulario de la plantilla"
export const DOCUMENT_SAVED = "Documento guardado."
export const SAVE_LOCKED = "El proceso de sílabos está abierto y la plantilla no se guardó. Páuselo en «Periodos académicos», desde otra pestaña, y vuelva a guardar: lo que escribió sigue en esta pantalla"
export const NO_DOCUMENT = "No hay documento guardado."
export const DOCUMENT_REQUIRED = "Adjunte el documento de Word (.docx)."
export const DOCUMENT_TOO_LARGE = "El documento no puede pesar más de 10 MB."
export const NO_SHEET_BASE = "No se pudo copiar al Formulario la alineación de la hoja: vuelva a abrir «Editar documento» y guarde"
export const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024
export const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

const DOCUMENT_DISK = "private"
export const DOCUMENT_NAME = "documento-plantilla.docx"
const DOCUMENT_CLASSIFICATION = "documento_plantilla"
export const DOCUMENT_HEADERS = { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" }

export type TemplateFormDeps = { forms: TemplateFormStore; templateLocked: () => Promise<boolean>; bankUses?: (targets: readonly string[]) => Promise<BankUse[]> }

export type TemplateDocumentDeps = TemplateFormDeps & { storage: StorageWriter; newObjectId: () => string; now: () => number; sheets: SheetBaseStore }

export type SystemVariable = { clave: string; nombre: string }

type UploadedDocument = { bytes: Buffer; campos: DocxField[]; hoja: string | null; formulario: Record<string, unknown> | null; confirmed: boolean; edited: string | null; replaced: boolean }

type DocumentSave = { response: Response; replaced: StoredTemplateDocument[]; saved: TemplateForm | null }

const tableMismatch = (name: string): string => `La tabla «${name}» de la hoja ya no coincide con el Formulario: su texto fijo no se alineó`

export function systemVariables(template: SyllabusTemplate): SystemVariable[] {
  return variableCatalog(template.definition)
    .filter((variable) => !shownInCard(variable))
    .map(({ key, label }) => ({ clave: key, nombre: phpString(label) || key }))
}

export async function jsonInput(request: Request): Promise<Record<string, unknown>> {
  try {
    const decoded = cleanJson(JSON.parse(await request.text()))
    return isRecord(decoded) ? decoded : {}
  } catch {
    return {}
  }
}

async function processLock(deps: TemplateFormDeps): Promise<Response | null> {
  return (await deps.templateLocked()) ? validationError({ process: [SAVE_LOCKED] }) : null
}

const DOCUMENT_MAX_UNPACKED = 200 * 1024 * 1024

/** Un .docx de pocos kilobytes puede pesar gigabytes al abrirlo: se abre cada parte sin pasar de lo que declara. */
function unpackedTooLarge(bytes: Buffer): boolean {
  let entries: ReturnType<typeof zipEntries>
  try {
    entries = zipEntries(bytes)
  } catch {
    return false
  }
  if (entries.length > 5000 || entries.reduce((sum, entry) => sum + entry.size, 0) > DOCUMENT_MAX_UNPACKED) return true
  try {
    for (const entry of entries) zipRead(bytes, entry)
    return false
  } catch {
    return true
  }
}

function uploadProblem(upload: UploadedFile | null | undefined): string | null {
  if (upload === undefined || upload === null) return DOCUMENT_REQUIRED
  if (clientExtension(upload.originalName).toLowerCase() !== "docx") return NOT_A_DOCX
  return upload.bytes.length > DOCUMENT_MAX_BYTES || unpackedTooLarge(upload.bytes) ? DOCUMENT_TOO_LARGE : null
}

export async function uploadedDocument(request: Request): Promise<UploadedDocument | Response> {
  const { input, files } = await multipartInput(request)
  const upload = files.documento
  const problem = uploadProblem(upload)
  if (problem !== null) return validationError({ documento: [problem] })
  const bytes = await withoutNotices((upload as UploadedFile).bytes)
  const campos = await docxFields(bytes)
  await assertNoLinkedContent(bytes)
  const flag = input[OPTION_BANK_CONFIRM]
  return { bytes: await withoutIconRoom(bytes), campos, hoja: typeof input.hoja === "string" ? input.hoja : null, formulario: sentForm(input.formulario), confirmed: flag === true || flag === "1" || flag === "true", edited: editedVersion(input), replaced: replaces(input) }
}

function sentForm(value: unknown): Record<string, unknown> | null {
  if (value === undefined) return null
  try {
    return { formulario: cleanJson(JSON.parse(String(value))) }
  } catch {
    return { formulario: null }
  }
}

type DocumentFiles = Pick<StorageWriter, "exists" | "get">

export async function storedDocument(document: StoredTemplateDocument | null, storage: DocumentFiles): Promise<Buffer | null> {
  if (document === null || !(await storage.exists(document.disk, document.path))) return null
  return storage.get(document.disk, document.path)
}

export function docxResponse(bytes: Buffer): Response {
  return new Response(new Uint8Array(bytes), { status: 200, headers: { ...DOCUMENT_HEADERS, "Content-Type": DOCX_MIME, "Content-Length": String(bytes.length) } })
}

export function pdfResponse(pdf: Buffer, filename: string): Response {
  return new Response(new Uint8Array(pdf), {
    status: 200,
    headers: { ...DOCUMENT_HEADERS, "Content-Type": "application/pdf", "Content-Length": String(pdf.length), "Content-Disposition": `inline; filename=${filename}` },
  })
}

function unknownFields(fields: DocxField[], storedForm: unknown, template: SyllabusTemplate): string[] {
  const form = templateFormSchema.safeParse(storedForm)
  const questions = form.success ? formQuestions(form.data).flatMap(({ question }) => [question.clave, ...sheetMarks(question).map(({ clave }) => clave), ...(question.tipo === "tabla" ? cellKeys(question.clave, question.ajustes.cuadricula) : [])].map((clave) => `formulario:${clave}`)) : []
  const known = new Set([...questions, ...systemVariables(template).map((variable) => `sistema:${variable.clave}`)])
  return fields.filter((field) => !known.has(`${field.origen}:${field.clave}`)).map((field) => `El campo «${field.alias}» no existe en el formulario ni en los datos del sistema`)
}

async function removeReplaced(documents: StoredTemplateDocument[], storage: StorageWriter): Promise<void> {
  for (const document of documents) {
    try {
      await storage.delete(document.disk, document.path)
    } catch (error) {
      console.warn("No se pudo borrar el documento anterior de la plantilla.", { archivo_id: document.id, error: error instanceof Error ? error.message : String(error) })
    }
  }
}

const questionOf = ({ clave }: DocxField): string => splitCellKey(clave)?.question ?? clave.split(OPTION_SEPARATOR, 1)[0]!

async function questionsInDocument(document: StoredTemplateDocument | null, storage: DocumentFiles): Promise<string[] | null> {
  if (document === null) return []
  try {
    const bytes = await storedDocument(document, storage)
    return bytes === null ? null : [...new Set((await docxFields(bytes)).filter(({ origen }) => origen === "formulario").map(questionOf))]
  } catch (error) {
    console.warn("No se pudo leer qué preguntas usa el documento de la plantilla.", { archivo_id: document.id, error: error instanceof Error ? error.message : String(error) })
    return null
  }
}

export async function templateFormOf(template: SyllabusTemplate, forms: TemplateFormStore, storage: DocumentFiles = storageWriter()): Promise<Response> {
  const parts = await forms.parts(template.id)
  if (parts === null) return modelNotFound(MODELS.template, template.id)
  return apiJson({ formulario: parts.formulario, variables_sistema: systemVariables(template), tiene_documento: parts.documento !== null, preguntas_en_documento: await questionsInDocument(parts.documento, storage) })
}

function initialTextProblems(form: TemplateForm): string[] {
  return formQuestions(form).flatMap(({ question }) => {
    const text = initialText(question)
    return text === null ? [] : Object.values(answerErrors(question, text) ?? {}).flat().map((problem) => `El texto inicial de «${question.nombre}» no es válido. ${problem}`)
  })
}

function conditionDataProblems(form: TemplateForm, template: SyllabusTemplate): string[] {
  const known = new Map(conditionData(template.definition).map((datum) => [datum.key, datum]))
  return formQuestions(form).flatMap(({ question }) =>
    (questionCondition(question)?.reglas ?? []).flatMap((rule) => {
      if (rule.dato === undefined) return []
      const datum = known.get(rule.dato)
      if (datum === undefined) return [`«${question.nombre}» se muestra según un dato que no existe o que no se conoce mientras el docente escribe`]
      if (!testsOfDatum(datum.numeric).includes(rule.prueba)) return [`«${question.nombre}» usa una comparación que «${datum.label}» no admite`]
      return datum.numeric && Number.isNaN(Number((rule.valor ?? "").replace(",", "."))) ? [`Escriba un número para comparar «${datum.label}» en «${question.nombre}»`] : []
    }),
  )
}

async function checkedForm(input: Record<string, unknown>, template: SyllabusTemplate): Promise<TemplateForm | Response> {
  const { data, errors } = await validateSchema(templateFormBody, input)
  if (errors !== null) return validationError(errors)
  const problems = [...initialTextProblems(data.formulario), ...conditionDataProblems(data.formulario, template)]
  return problems.length > 0 ? validationError({ formulario: problems }) : data.formulario
}

/** Answers 409 with the bank groups that would lose fields, unless the change was already confirmed. */
async function bankConfirmation(template: SyllabusTemplate, form: TemplateForm, confirmed: boolean, bankUses: TemplateFormDeps["bankUses"]): Promise<Response | null> {
  if (confirmed || bankUses === undefined) return null
  const next = formTemplate(template, form)
  const lost = lostTargets(templateOptionTargets(template.definition, template.sections), templateOptionTargets(next.definition, next.sections))
  if (lost.length === 0) return null
  const impact = bankImpact(lost, await bankUses(lost.map((target) => target.id)))
  return impact.length === 0 ? null : apiJson({ message: OPTION_BANK_LOSES, option_bank: impact }, 409)
}

export async function saveTemplateFormOf(request: Request, template: SyllabusTemplate, deps: TemplateFormDeps): Promise<Response> {
  const input = await jsonInput(request)
  const form = await checkedForm(input, template)
  if (form instanceof Response) return form
  const locked = await processLock(deps)
  if (locked !== null) return locked
  const unconfirmed = await bankConfirmation(template, form, input[OPTION_BANK_CONFIRM] === true, deps.bankUses)
  if (unconfirmed !== null) return unconfirmed
  const edited = editedVersion(input)
  return deps.forms.transaction(async (tx) => {
    const current = await tx.lockedTemplate(template.id)
    if (current === null) return modelNotFound(MODELS.template, template.id)
    if (edited !== null && edited !== formVersion(current.formulario)) return changedMeanwhile(FORM_NAME)
    const saved = await tx.saveForm(template.id, form)
    return apiJson({ message: FORM_SAVED, formulario: saved, version: formVersion(saved) })
  })
}

export async function previewTemplateFormOf(request: Request, template: SyllabusTemplate): Promise<Response> {
  const { data, errors } = await validateSchema(templateFormBody, await jsonInput(request))
  return errors !== null ? validationError(errors) : teacherPreviewOf(formTemplate(template, data.formulario))
}

export async function templateDocumentOf(template: SyllabusTemplate, deps: Pick<TemplateDocumentDeps, "forms" | "storage">): Promise<Response> {
  const parts = await deps.forms.parts(template.id)
  if (parts === null) return modelNotFound(MODELS.template, template.id)
  const bytes = await storedDocument(parts.documento, deps.storage)
  return bytes === null ? jsonError(404, NO_DOCUMENT) : docxResponse(bytes)
}

type SheetRead = { changes: SheetAlignChanges | null; unread: boolean }

async function sheetRead(bytes: Buffer, opened: TableGrids | null): Promise<SheetRead> {
  if (opened === null) return { changes: null, unread: (await drawnFormTables(bytes)).length > 0 }
  return { changes: await sheetAlignChanges(bytes, opened), unread: false }
}

function alignedForm(stored: unknown, { changes, unread }: SheetRead): { avisos: string[]; form: TemplateForm | null; changed: boolean } {
  const parsed = templateFormSchema.safeParse(stored)
  const form = parsed.success ? parsed.data : null
  const names = new Map(form === null ? [] : formQuestions(form).map(({ question }) => [question.clave, question.nombre]))
  const avisos = [...(unread ? [NO_SHEET_BASE] : []), ...(changes?.mismatched ?? []).map((question) => tableMismatch(names.get(question) ?? question))]
  if (form === null || changes === null) return { avisos, form, changed: false }
  const aligned = withSheetAligns(form, changes.changes)
  return { avisos, form: aligned, changed: !isDeepStrictEqual(aligned, form) }
}

export async function saveTemplateDocumentOf(request: Request, session: AppSession, template: SyllabusTemplate, deps: TemplateDocumentDeps): Promise<Response> {
  const uploaded = await uploadedDocument(request)
  if (uploaded instanceof Response) return uploaded
  const { bytes, campos, hoja, edited } = uploaded
  const sent = uploaded.formulario === null ? null : await checkedForm(uploaded.formulario, template)
  if (sent instanceof Response) return sent
  const locked = await processLock(deps)
  if (locked !== null) return locked
  const sheet = await openedSheet(deps.sheets, hoja, template.id)
  const opened = sheet?.cuadriculas ?? null
  const read = await sheetRead(bytes, opened)
  const objectId = deps.newObjectId()
  const path = `formato-silabo/plantilla-${stampOf(deps.now())}-${objectId.slice(-6)}.docx`
  let written = false
  let saved: DocumentSave
  try {
    saved = await deps.forms.transaction(async (tx): Promise<DocumentSave> => {
      const current = await tx.lockedTemplate(template.id)
      if (current === null) return { response: modelNotFound(MODELS.template, template.id), replaced: [], saved: null }
      if (edited !== null && edited !== formVersion(current.formulario)) return { response: changedMeanwhile(FORM_NAME), replaced: [], saved: null }
      if (!uploaded.replaced && sheet?.documento !== undefined && sheet.documento !== (current.documento?.id ?? null)) return { response: changedMeanwhile("El documento de Word de la plantilla"), replaced: [], saved: null }
      const base = sent ?? current.formulario
      const unknown = unknownFields(campos, base, template)
      if (unknown.length > 0) return { response: validationError({ documento: unknown }), replaced: [], saved: null }
      const { avisos, form, changed } = alignedForm(base, read)
      const unconfirmed = form !== null && (changed || sent !== null) ? await bankConfirmation(template, form, uploaded.confirmed, tx.bankUses ?? deps.bankUses) : null
      if (unconfirmed !== null) return { response: unconfirmed, replaced: [], saved: null }
      await deps.storage.put(DOCUMENT_DISK, path, bytes)
      written = true
      await tx.insertObject({
        id: objectId,
        disk: DOCUMENT_DISK,
        path,
        name: DOCUMENT_NAME,
        mime: DOCX_MIME,
        size: bytes.length,
        sha256: createHash("sha256").update(bytes).digest("hex"),
        classification: DOCUMENT_CLASSIFICATION,
        ownerId: session.user.id,
        storedAt: deps.now(),
      })
      await tx.saveDocument(template.id, objectId)
      const stored = changed || sent !== null ? await tx.saveForm(template.id, form) : current.formulario
      const replaced = await tx.deleteUnusedDocuments(objectId)
      return { response: apiJson({ message: DOCUMENT_SAVED, campos, avisos, formulario_cambiado: changed, version: formVersion(stored) }), replaced, saved: form }
    })
  } catch (error) {
    if (written) await deps.storage.delete(DOCUMENT_DISK, path)
    throw error
  }
  await removeReplaced(saved.replaced, deps.storage)
  if (opened !== null && saved.saved !== null) await keepSheetBase(deps.sheets, hoja!, { plantilla: template.id, cuadriculas: tableGrids(saved.saved), documento: objectId })
  return saved.response
}
