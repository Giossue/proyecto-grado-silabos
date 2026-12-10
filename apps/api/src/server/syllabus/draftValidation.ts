import { addsNothing, openShape, optionalText, teacherDefault, teacherEdits, writtenValue } from "../configuration/teacherText"
import { HttpFailure, Missing } from "../http/failures"
import type { PrismaService } from "../../prisma/prisma.service"
import { decimalComma, entriesProblem, LIST_KIND, TABLE_KIND, type ResponseSettings } from "@silabos/shared/lib/responseKinds"
import { isTable, sumGoals } from "@silabos/shared/lib/responseTable"
import { ruleFailures } from "@silabos/shared/lib/blocks/rules"
import type { BlockRule } from "@silabos/shared/lib/blocks/types"
import { defaultBridgeDeps } from "../auth/requireSession"
import type { BridgeDeps, AppSession } from "../auth/types"
import { isUuid } from "../academic/structure"
import { aborted, apiJson } from "../http/responses"
import { isPhpArray, list, record, type PhpRecord } from "../configuration/phpValues"
import { clearHidden, shownResponses, syllabusConditions, type Answers } from "../configuration/responseConditions"
import { profileTemplates } from "../configuration/subjectProfileFields"
import { documentIsEmpty, fieldResponseNormalize } from "../configuration/templateRehearsal"
import { resolveVariables, teacherEditable, type TemplateField } from "../configuration/templatePresentation"
import {
  asksForAnswer,
  awaitsRows,
  normalizeFieldDocument,
  fieldDocumentIsEmpty,
  blank,
  fieldConditions,
  foundResponses,
  isDocument,
  listTable,
  pendingResponses,
  RESPONSE_NODE,
  responseAnswered,
  responseAttrs,
  responsesEnabled,
  responseTemplate,
  TemplateValidationError,
  type TemplateDefinition,
} from "../configuration/templateRuntime"
import type { TemplateStore } from "../shared/templateStore"
import { institutionToday } from "../shared/clock"
import type { DraftSyllabus, LockedSyllabus } from "./draftField"
import { identificationOf, type IdentificationSource } from "./identificationCard"
import { blockKinds, blockLinks, filledCount, linkedEntries, SAME_COUNT, splitLink } from "../configuration/blockLinks"
import { mayEdit } from "./policy"
import { createDraftValidationStore } from "./draftValidationQueries"
import { modelNotFound } from "../http/router"
import { MODELS } from "../http/models"
import { requireBound, type Binder } from "./boundSession"
import { deliveryDateSection } from "./snapshotDocuments"

export type ValidationField = { id: string; key: string; responsible: string; content: unknown; displayName: string }
export type ValidationIssue = { field_id: string | null; code: string; severity: string; message: string }

export interface DraftValidationTx {
  lockSyllabus(id: string): Promise<LockedSyllabus | null>
  templateStore: TemplateStore
  documentFields(id: string): Promise<ValidationField[]>
  values(id: string): Promise<Map<string, unknown>>
  identification(id: string): Promise<IdentificationSource>
  /** Fecha de entrega que eligió el docente en el punto 12, o null. */
  deliveryDate(id: string): Promise<string | null>
  /** Guarda respuestas de una plantilla anterior: el formulario solo muestra esos campos y no el punto 12. */
  archived(id: string): Promise<boolean>
}

export const DELIVERY_DATE_MISSING = "Elige la «Fecha de entrega» en el punto 12 antes de enviar."

export interface DraftValidationStore {
  syllabus(id: string, userId: string): Promise<DraftSyllabus | null>
  transaction<T>(work: (tx: DraftValidationTx) => Promise<T>): Promise<T>
}

export type DraftValidationDeps = { bridge: BridgeDeps; store: DraftValidationStore; today: () => string }

export function defaultDraftValidationDeps(prisma: PrismaService): DraftValidationDeps {
  return { bridge: defaultBridgeDeps(), store: createDraftValidationStore(prisma), today: institutionToday }
}

function answered(template: PhpRecord, value: PhpRecord, definition: TemplateDefinition): boolean {
  if (template.type === RESPONSE_NODE) return !responseAnswered(template.attrs ?? []) && responseAnswered(value.attrs ?? [])
  if (blank(template) || template.type === "documentBlock") return !documentIsEmpty({ type: "doc", content: [value] }, definition)
  const rows = list(template.content ?? [])
  const repeats = template.type === "table" && listTable(template)
  return list(value.content ?? []).some((child, index) => {
    const source = rows[index] ?? (repeats ? (rows[rows.length - 1] ?? null) : null)
    return isPhpArray(source) && answered(record(source), record(child), definition)
  })
}

function responseIsEmpty(template: unknown, value: unknown, definition: TemplateDefinition): boolean {
  if (!responsesEnabled(definition)) return documentIsEmpty(value, definition)
  if (!isDocument(value)) return true
  return !answered(responseTemplate(record(template)), record(value), definition)
}

function responseViolation(attrs: unknown): string | undefined {
  try {
    const answer = responseAttrs(attrs)
    return answer.kind === LIST_KIND ? (entriesProblem(answer.value, answer as ResponseSettings) ?? undefined) : undefined
  } catch (error) {
    if (!(error instanceof TemplateValidationError)) throw error
    return Object.values(error.errors).flat()[0]
  }
}

function violations(document: unknown): string[] {
  const messages = foundResponses(document).map(responseViolation)
  return [...new Set(messages.filter((message): message is string => message !== undefined))]
}

function missedHours(document: unknown, variables: Record<string, string>): string[] {
  return foundResponses(document).flatMap((attrs) => {
    const { kind, table, value } = record(attrs)
    if (kind !== TABLE_KIND || !isTable(table) || !responseAnswered(attrs)) return []
    return sumGoals(table, value).flatMap(({ label, goal, used }) => {
      const wanted = Number((variables[goal] ?? "").trim().replace(",", ".") || Number.NaN)
      return Number.isNaN(wanted) || Math.abs(wanted - used) <= 0.001 ? [] : [`${label} ${decimalComma(used)} de ${decimalComma(wanted)}`]
    })
  })
}

function blockIssues(field: ValidationField, value: unknown, variables: Record<string, string>, definition: TemplateDefinition): ValidationIssue[] {
  if (!isDocument(value)) return []
  const content = record(value).content
  return list(isPhpArray(content) ? content : []).flatMap((node) => {
    if (!isPhpArray(node) || record(node).type !== "documentBlock") return []
    const attrs = isPhpArray(record(node).attrs) ? record(record(node).attrs) : {}
    const kind = attrs.kind
    const block = typeof kind === "string" ? definition.blocks[kind] : undefined
    if (block === undefined || block === null) return []
    const rules = list(record(block).rules ?? []) as BlockRule[]
    const blockValue = isPhpArray(attrs.value) ? record(attrs.value) : {}
    return ruleFailures(rules, blockValue, variables, "submit").map((failure) => ({ field_id: field.id, code: failure.code, severity: "error", message: failure.message }))
  })
}

function unansweredQuestions(schema: unknown, value: unknown): string[] {
  return Object.entries(isPhpArray(schema) ? record(schema) : {}).flatMap(([key, entry]) => {
    if (!isPhpArray(entry)) return []
    const property = record(entry)
    if (property.keep_if !== undefined && property.keep_if !== null) return []
    const given = isPhpArray(value) ? record(value)[key] : undefined
    if (property.type === "object") return unansweredQuestions(property.properties, given)
    const empty = given === undefined || given === null || given === "" || (isPhpArray(given) && Object.keys(record(given)).length === 0)
    return empty && typeof property.title === "string" && property.title.trim() !== "" ? [property.title.trim()] : []
  })
}

function missingQuestion(document: unknown, definition: TemplateDefinition): string | null {
  const nodes = isDocument(document) ? list(record(document).content ?? []) : []
  const missing = nodes.flatMap((node) => {
    if (!isPhpArray(node) || record(node).type !== "documentBlock") return []
    const attrs = isPhpArray(record(node).attrs) ? record(record(node).attrs) : {}
    const block = typeof attrs.kind === "string" ? definition.blocks[attrs.kind] : undefined
    return block === undefined || block === null ? [] : unansweredQuestions(record(block).value, attrs.value)
  })
  return missing.length === 1 ? missing[0]! : null
}

function fieldIssues(
  field: ValidationField,
  original: unknown,
  stored: unknown,
  answers: Answers,
  variables: Record<string, string>,
  definition: TemplateDefinition,
): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const issue = (code: string, message: string) => issues.push({ field_id: field.id, code, severity: "error", message })
  const rewritable = teacherEdits(original)
  const template = clearHidden(original, answers, true)
  const shown = clearHidden(stored, answers, true)
  const unfilledRows = rewritable && teacherDefault(original) && awaitsRows(original, definition) && (!isDocument(stored) || addsNothing(normalizeFieldDocument(original, definition), normalizeFieldDocument(stored, definition)))
  const empty = rewritable
    ? unfilledRows || fieldDocumentIsEmpty(isDocument(stored) ? stored : original, definition)
    : responseIsEmpty(template, shown, definition) && !optionalText(original) && (!responsesEnabled(definition) || asksForAnswer(responseTemplate(record(template))))
  const shownAnswers = shownResponses(isDocument(stored) ? stored : original, answers)
  const pending = pendingResponses(shownAnswers)
  const name = field.displayName
  if (empty) issue("campo_obligatorio_faltante", `«${missingQuestion(isDocument(stored) ? stored : original, definition) ?? name}» está vacío. Complétalo antes de enviar.`)
  if (pending.without_options > 0) issue("respuesta_sin_opciones", `«${name}» tiene una respuesta sin opciones para elegir: pídalas al coordinador.`)
  if (!empty && pending.unanswered > 0) issue("respuesta_faltante", `«${name}» tiene una respuesta sin contestar. Elija una opción o escriba la respuesta antes de enviar.`)
  for (const violation of violations(shownAnswers)) issue("respuesta_fuera_de_limite", `«${name}»: ${violation}`)
  const missed = missedHours(shownAnswers, variables)
  if (missed.length > 0) issue("horas_no_coinciden", `«${name}»: las horas no son las de la asignatura: ${missed.join(", ")}.`)
  if (responsesEnabled(definition) && isPhpArray(stored)) {
    try {
      fieldResponseNormalize(original, stored, definition, "value", field.content)
    } catch (error) {
      if (!(error instanceof TemplateValidationError)) throw error
      issue("estructura_respuesta_modificada", "El formato de este campo cambió. Complete las respuestas en la estructura vigente.")
    }
  }
  return [...issues, ...blockIssues(field, stored, variables, definition)]
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLocaleLowerCase("es") + text.slice(1)
}

function countIssues(field: ValidationField, fields: ValidationField[], held: Map<string, unknown>, definition: TemplateDefinition): ValidationIssue[] {
  return blockKinds(held.get(field.id)).flatMap((kind) =>
    blockLinks(kind, definition.blocks[kind])
      .filter((link) => link.name === SAME_COUNT)
      .flatMap((link) => {
        const { key, path } = splitLink(link.target)
        const other = fields.find((candidate) => candidate.key === key)
        const own = linkedEntries(held.get(field.id), link.path)
        const theirs = other === undefined ? null : linkedEntries(held.get(other.id), path)
        if (own === null || theirs === null || other === undefined) return []
        const [mine, wanted] = [filledCount(own), filledCount(theirs)]
        if (mine === wanted || mine === 0 || wanted === 0) return []
        const message = `Hay ${mine} ${lowerFirst(field.displayName)} y ${wanted} ${lowerFirst(other.displayName)}; deben ser la misma cantidad.`
        return [{ field_id: field.id, code: "cantidad_distinta", severity: "error", message }]
      }),
  )
}

async function runValidation(tx: DraftValidationTx, syllabusId: string) {
  const locked = await tx.lockSyllabus(syllabusId)
  if (locked === null) throw new Missing(MODELS.syllabus, syllabusId)
  const template = await tx.templateStore.template()
  if (template === null) throw new Missing(MODELS.template)
  const definition = template.definition
  const values = await tx.values(locked.id)
  const variables = resolveVariables(definition, { identification: identificationOf(await tx.identification(locked.id)) })
  const templates = await profileTemplates({ template, definition, store: tx.templateStore })
  const conditions = syllabusConditions(template, fieldConditions(definition), values, templates)
  const issues: ValidationIssue[] = []
  const fields = await tx.documentFields(locked.id)
  const held = new Map(fields.map((field) => [field.id, writtenValue(templates[field.id] ?? field.content, values.get(field.id) ?? null)]))
  for (const field of fields) {
    if (!teacherEditable({ id: field.id, responsible: field.responsible } as TemplateField, templates) || conditions.hidden.has(field.id)) continue
    const source = templates[field.id] ?? field.content
    issues.push(...fieldIssues(field, openShape(source), held.get(field.id), conditions.answers, variables, definition))
    issues.push(...countIssues(field, fields, held, definition))
  }
  const asksDeliveryDate = deliveryDateSection(template) !== null && !(await tx.archived(locked.id))
  if (asksDeliveryDate && (await tx.deliveryDate(locked.id)) === null) issues.push({ field_id: null, code: "fecha_entrega_faltante", severity: "error", message: DELIVERY_DATE_MISSING })
  return { version: locked.version, issues }
}

export function draftValidationBinder(syllabusId: string, deps: Pick<DraftValidationDeps, "store">): Binder<DraftSyllabus> {
  return async (user) => {
    const syllabus = isUuid(syllabusId) ? await deps.store.syllabus(syllabusId, user.id) : null
    return syllabus === null ? modelNotFound(MODELS.syllabus, syllabusId) : syllabus
  }
}

export async function validateDraft(request: Request, syllabusId: string, deps: DraftValidationDeps): Promise<Response> {
  const bound = await requireBound(request, draftValidationBinder(syllabusId, deps), deps.bridge)
  if (bound instanceof Response) return bound
  return validateDraftFor(bound.session, bound.bound, deps)
}

export async function validateDraftFor(session: AppSession, syllabus: DraftSyllabus, deps: DraftValidationDeps): Promise<Response> {
  if (!mayEdit(session, syllabus, deps.today())) return aborted(403)
  let result: Awaited<ReturnType<typeof runValidation>>
  try {
    result = await deps.store.transaction((tx) => runValidation(tx, (syllabus as DraftSyllabus).id))
  } catch (error) {
    if (error instanceof HttpFailure) return error.response
    throw error
  }
  const blocking = result.issues.filter((issue) => issue.severity === "error").length
  return apiJson({
    message: blocking === 0 ? "Validación completada sin errores bloqueantes." : "Validación completada. Revise los campos señalados.",
    validation: { version_bloqueo: result.version, blocking_errors: blocking, warnings: result.issues.length - blocking, results: result.issues },
  })
}
