import { MODELS } from "../http/models"
import { randomUUID } from "node:crypto"
import { defaultBridgeDeps, requireSession } from "../auth/requireSession"
import type { BridgeDeps, AppSession } from "../auth/types"
import { requestInput, type PhpArray } from "../http/input"
import { apiJson, validationError } from "../http/responses"
import { officialFormatSchema } from "@silabos/shared/schemas/template"
import { validateSchema } from "../http/schemaValidation"
import { uuid7 } from "../http/uuid7"
import { requestBoolean } from "../syllabus/inProgressWorkHelpers"
import { Missing, Rejected, settle } from "../syllabus/reviewDecisions"
import { initialAiReadableKeys } from "../ai/readableFields"
import { officialDefinition, officialSections } from "./officialTemplate"

export { officialDefinition, officialSections }
import { phpShape, type PhpRecord } from "./phpValues"
import { DraftRequest, prepareDraft, storedFieldContent, toRuntime, validatedSections, type DraftSection } from "./templateDraft"
import type { SyllabusTemplate } from "./templatePresentation"
import { boundTemplate, FORBIDDEN, managesTemplates } from "./templateReads"
import { TemplateValidationError, type TemplateDefinition } from "./templateRuntime"
import { leavesTemplateAsItIs } from "./templateRehearsal"
import { errorsInSpanish, repeatedKeys, writtenInSpanish } from "./templateSpanish"
import type { TemplateStore } from "../shared/templateStore"
import type { DocumentSection, StoredField } from "./templateStructure"

export const PROCESS_LOCK_REASON = "Proceso activo"
export const NOTHING_TO_SAVE = "No había cambios que guardar."
export const TEMPLATE_EXISTS = "La plantilla institucional ya existe. Edítela en lugar de crear otra."

export interface ProvisionTx {
  anyTemplate(): Promise<boolean>
  lockTemplate(templateId: string): Promise<SyllabusTemplate | null>
  insertTemplate(templateId: string, definition: TemplateDefinition): Promise<void>
  hasStructure(templateId: string): Promise<boolean>
  syncDocument(templateId: string, sections: DocumentSection[]): Promise<void>
  suffixRetiredSections(templateId: string): Promise<void>
  insertField(field: StoredField): Promise<void>
  saveDefinition(templateId: string, definition: TemplateDefinition): Promise<void>
  rewriteDefinitionText(templateId: string, definition: TemplateDefinition): Promise<void>
  liveState(templateId: string): Promise<LiveTemplateState>
  coordinationFields(templateId: string): Promise<Map<string, string>>
  moveSubjectValues(from: string, to: string): Promise<void>
  createdHere?(templateId: string): boolean
  aiReadableKeys(templateId: string): Promise<Set<string>>
  allowAiReading(templateId: string, keys: string[]): Promise<void>
}

export type LiveTemplateState = { definition: string | null; blocks: number; fields: number }

export interface ProvisionStore {
  templateLocked(): Promise<boolean>
  transaction<T>(work: (tx: ProvisionTx) => Promise<T>): Promise<T>
}

export type ProvisionDeps = {
  bridge: BridgeDeps
  store: TemplateStore
  provision: ProvisionStore
  newTemplateId: () => string
  newBlockId: () => string
  newFieldId: () => string
}

export function defaultProvisionDeps(provision: ProvisionStore, store: TemplateStore): ProvisionDeps {
  return { bridge: defaultBridgeDeps(), store, provision, newTemplateId: uuid7, newBlockId: randomUUID, newFieldId: uuid7 }
}

async function buildStructure(tx: ProvisionTx, deps: Pick<ProvisionDeps, "newBlockId" | "newFieldId">, templateId: string, structure: DraftSection[], definition: TemplateDefinition): Promise<void> {
  const sections: DocumentSection[] = []
  const fields: Omit<StoredField, "id">[] = []
  structure.forEach((section, sectionIndex) => {
    const blocks = section.fields.map((field, fieldIndex) => {
      const blockId = deps.newBlockId()
      fields.push({ templateId, blockId, responsible: field.responsible, content: storedFieldContent(field, definition) })
      return { id: blockId, key: field.key, title: field.label ?? "", position: fieldIndex + 1 }
    })
    sections.push({ id: deps.newBlockId(), key: section.key, title: section.title, orientation: section.orientation ?? "portrait", position: sectionIndex + 1, blocks })
  })
  await tx.syncDocument(templateId, sections)
  for (const field of fields) await tx.insertField({ id: deps.newFieldId(), ...field })
  if (tx.createdHere?.(templateId)) await tx.allowAiReading(templateId, initialAiReadableKeys(structure, definition))
}

async function retireStructure(tx: ProvisionTx, templateId: string): Promise<void> {
  if (!(await tx.hasStructure(templateId))) return
  await tx.syncDocument(templateId, [])
  await tx.suffixRetiredSections(templateId)
}

async function lockedTemplate(tx: ProvisionTx, templateId: string): Promise<SyllabusTemplate> {
  const template = await tx.lockTemplate(templateId)
  if (template === null) throw new Missing(MODELS.template)
  return template
}

export type ProvisionWriteDeps = Omit<ProvisionDeps, "store">

async function guarded(original: Request, deps: ProvisionWriteDeps, work: () => Promise<Response>): Promise<Response> {
  return settle(original, deps, async () => {
    try {
      return await work()
    } catch (error) {
      if (error instanceof TemplateValidationError) return validationError(error.errors)
      throw error
    }
  })
}

async function processLock(deps: ProvisionWriteDeps): Promise<Response | null> {
  return (await deps.provision.templateLocked()) ? validationError({ process: [PROCESS_LOCK_REASON] }) : null
}

export async function createTemplate(request: Request, deps: ProvisionDeps): Promise<Response> {
  const original = request.clone()
  const input = await requestInput(request.clone())
  const session = await requireSession(request, { verified: true, activeRole: "required" }, deps.bridge)
  if (session instanceof Response) return session
  if (!managesTemplates(session)) return apiJson({ message: FORBIDDEN }, 403)
  return createTemplateOf(original, input, deps)
}

export async function createTemplateOf(original: Request, input: PhpArray, deps: ProvisionWriteDeps): Promise<Response> {
  const { errors } = await validateSchema(officialFormatSchema, input)
  if (errors !== null) return validationError(errors)
  const isOfficial = requestBoolean(input.official)
  const locked = await processLock(deps)
  if (locked !== null) return locked
  return guarded(original, deps, async () => {
    const templateId = await deps.provision.transaction(async (tx) => {
      if (await tx.anyTemplate()) throw new Rejected(validationError({ template: [TEMPLATE_EXISTS] }))
      const id = deps.newTemplateId()
      await tx.insertTemplate(id, officialDefinition())
      await tx.syncDocument(id, [])
      if (isOfficial) await buildStructure(tx, deps, id, officialSections(), officialDefinition())
      return id
    })
    return apiJson({ message: isOfficial ? "Plantilla creada con el formato oficial." : "Plantilla vacía creada.", template_id: templateId }, 201)
  })
}

async function managed(request: Request, templateId: string, deps: ProvisionDeps): Promise<{ session: AppSession; template: SyllabusTemplate } | Response> {
  const bound = await boundTemplate(request, templateId, deps)
  if (bound instanceof Response) return bound
  if (!managesTemplates(bound.session)) return apiJson({ message: FORBIDDEN }, 403)
  return bound
}

export async function formatTemplate(request: Request, templateId: string, deps: ProvisionDeps): Promise<Response> {
  const original = request.clone()
  const bound = await managed(request, templateId, deps)
  if (bound instanceof Response) return bound
  return formatTemplateOf(original, bound.template, deps)
}

export async function formatTemplateOf(original: Request, bound: SyllabusTemplate, deps: ProvisionWriteDeps): Promise<Response> {
  const locked = await processLock(deps)
  if (locked !== null) return locked
  return guarded(original, deps, async () => {
    await deps.provision.transaction(async (tx) => {
      const template = await lockedTemplate(tx, bound.id)
      const readable = await tx.aiReadableKeys(template.id)
      await retireStructure(tx, template.id)
      await buildStructure(tx, deps, template.id, officialSections(), officialDefinition())
      await tx.saveDefinition(template.id, officialDefinition())
      await tx.allowAiReading(template.id, [...readable])
    })
    return apiJson({ message: "Plantilla restablecida al formato oficial." })
  })
}

export async function clearTemplate(request: Request, templateId: string, deps: ProvisionDeps): Promise<Response> {
  const original = request.clone()
  const bound = await managed(request, templateId, deps)
  if (bound instanceof Response) return bound
  return clearTemplateOf(original, bound.template, deps)
}

export async function clearTemplateOf(original: Request, bound: SyllabusTemplate, deps: ProvisionWriteDeps): Promise<Response> {
  const locked = await processLock(deps)
  if (locked !== null) return locked
  return guarded(original, deps, async () => {
    await deps.provision.transaction(async (tx) => {
      const template = await lockedTemplate(tx, bound.id)
      await retireStructure(tx, template.id)
    })
    return apiJson({ message: "Plantilla vaciada." })
  })
}

export async function importTemplateJson(request: Request, templateId: string, deps: ProvisionDeps): Promise<Response> {
  const original = request.clone()
  const input = await requestInput(request.clone())
  const bound = await managed(request, templateId, deps)
  if (bound instanceof Response) return bound
  return importTemplateJsonOf(original, input, bound.template, deps)
}

function sameText(stored: string | null, definition: TemplateDefinition): boolean {
  return stored !== null && JSON.stringify(JSON.parse(stored)) === JSON.stringify(phpShape(definition))
}

export async function importTemplateJsonOf(original: Request, raw: PhpArray, bound: SyllabusTemplate, deps: ProvisionWriteDeps): Promise<Response> {
  const input = toRuntime(raw) as PhpRecord
  const current = bound.definition
  return guarded(original, deps, async () => {
    const repeated = repeatedKeys(input)
    if (Object.keys(repeated).length > 0) return validationError(repeated)
    const draft = new DraftRequest(prepareDraft(input), current)
    const errors = await draft.errors()
    if (Object.keys(errors).length > 0) return validationError(writtenInSpanish(input) ? errorsInSpanish(errors) : errors)
    const locked = await processLock(deps)
    if (locked !== null) return locked
    const sections = validatedSections(draft.input)
    const definition = draft.definition()
    const created = new Set(sections.flatMap((section) => section.fields).filter((field) => field.created === true).map((field) => field.key))
    const changed = await deps.provision.transaction(async (tx) => {
      const template = await lockedTemplate(tx, bound.id)
      const readable = await tx.aiReadableKeys(template.id)
      const live = await tx.liveState(template.id)
      if (leavesTemplateAsItIs(template, sections, definition, { readable, blocks: live.blocks, fields: live.fields })) {
        if (!sameText(live.definition, definition)) await tx.rewriteDefinitionText(template.id, definition)
        return false
      }
      const previous = await tx.coordinationFields(template.id)
      await retireStructure(tx, template.id)
      await tx.saveDefinition(template.id, definition)
      await buildStructure(tx, deps, template.id, sections, definition)
      for (const [key, fieldId] of await tx.coordinationFields(template.id)) {
        const old = previous.get(key)
        if (old !== undefined && old !== fieldId) await tx.moveSubjectValues(old, fieldId)
      }
      await tx.allowAiReading(template.id, [...readable].filter((key) => !created.has(key)))
      return true
    })
    return apiJson(changed ? { message: "Plantilla importada desde el JSON." } : { message: NOTHING_TO_SAVE, changed: false })
  })
}

export { buildStructure }
