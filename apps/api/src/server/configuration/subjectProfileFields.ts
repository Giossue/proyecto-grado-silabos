import { TEMPLATE_ACCEPTED, templateAccepted } from "@silabos/shared/lib/responseKinds"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { isPhpArray, phpEquals, type PhpRecord } from "./phpValues"
import {
  followTemplate,
  isDocument,
  normalizeFieldDocument,
  responsesEnabled,
  responseTemplate,
  responseWithin,
  templateFor,
  withoutOwnOptions,
  writable,
  type TemplateDefinition,
} from "./templateRuntime"
import { fieldSection, isCareerField, isTeacherField, teacherOnly, teacherTemplate, templateFields, type SyllabusTemplate, type TemplateField } from "./templatePresentation"
import type { TemplateStore } from "../shared/templateStore"
import { markTeacherChoice, markTeacherEdits, markTeacherLocked, teacherEdits, teacherFills, teacherLocked, teacherOptions, withoutSpaces, withoutTeacherFills } from "./teacherText"

export type ProfileContext = { template: SyllabusTemplate; definition: TemplateDefinition; store: TemplateStore }

export function profileFields(context: ProfileContext): TemplateField[] {
  return templateFields(context.template).filter((field) => isCareerField(field) && !isTeacherField(field, context.definition) && writable(field.content, context.definition))
}

export function presentedProfileFields(context: ProfileContext, fields: TemplateField[]) {
  const positions = profilePositions(context)
  return fields.map((field) => ({
    id: field.id,
    key: field.key,
    label: field.label,
    quien_llena: field.responsible,
    content: field.content,
    ...(responsesEnabled(context.definition) ? { template: responseTemplate(normalizeFieldDocument(field.content, context.definition)) } : {}),
    section: fieldSection(context.template, field)?.title ?? null,
    position: positions.get(field.id) ?? 0,
  }))
}

export function profilePositions(context: ProfileContext): Map<string, number> {
  const positions = new Map<string, number>()
  templateFields(context.template).forEach((field, index) => positions.set(field.id, index))
  return positions
}

export function profileTemplateOf(content: unknown, stored: unknown, definition: TemplateDefinition): PhpRecord | null {
  const template = templateFor(content, stored, definition)
  if (phpEquals(template, content) || phpEquals(template, responseTemplate(normalizeFieldDocument(content, definition)))) return null
  return withoutOwnOptions(template) as PhpRecord
}

function legacyTemplateOf(content: unknown, stored: unknown, definition: TemplateDefinition): PhpRecord | null {
  const template = profileTemplateOf(content, stored, definition)
  if (template === null || !teacherFills(template)) return template
  return profileTemplateOf(content, withoutTeacherFills(template), definition)
}

export function careerValue(content: unknown, stored: unknown, definition: TemplateDefinition): unknown {
  return responseWithin(normalizeFieldDocument(content, definition)) ? stored : withoutSpaces(stored)
}

function withoutMarks(document: PhpRecord): PhpRecord {
  const { attrs: _marks, ...rest } = document
  void _marks
  return rest
}

export function teacherTemplateOf(content: unknown, stored: unknown, definition: TemplateDefinition): PhpRecord {
  const career = profileTemplateOf(content, careerValue(content, stored, definition), definition)
  const document = withoutMarks(career ?? normalizeFieldDocument(content, definition))
  if (teacherLocked(stored)) return markTeacherLocked(document)
  return responseWithin(document) ? document : markTeacherChoice(document, teacherOptions(stored))
}

function keyByField<T extends { fieldId: string }>(items: T[]): Map<string, T> {
  const keyed = new Map<string, T>()
  for (const item of items) keyed.set(item.fieldId, item)
  return keyed
}

export async function profileTemplates(context: ProfileContext, subjectId: string): Promise<Record<string, PhpRecord>> {
  const templates: Record<string, PhpRecord> = {}
  const teachers = new Set<string>()
  for (const field of templateFields(context.template)) {
    if (!teacherOnly(field, context.definition)) continue
    teachers.add(field.id)
    const template = teacherTemplate(field, context.definition)
    if (template !== null) templates[field.id] = template
  }
  const stored = keyByField((await context.store.subjectValues(subjectId)).filter((row) => !teachers.has(row.fieldId)))
  for (const field of profileFields(context)) templates[field.id] = teacherTemplateOf(field.content, stored.get(field.id)?.value ?? null, context.definition)
  if (stored.size === 0) return templates
  for (const field of await context.store.liveFields([...stored.keys()], true)) {
    if (field.id in templates) continue
    const template = legacyTemplateOf(field.content, stored.get(field.id)?.value ?? null, context.definition)
    if (template !== null) templates[field.id] = template
  }
  return templates
}

export async function profileValues(context: ProfileContext, subjectId: string): Promise<Map<string, PhpRecord | null>> {
  const rows = await context.store.subjectValues(subjectId)
  const definitions = new Map((await context.store.liveFields(rows.map((row) => row.fieldId), false)).map((field) => [field.id, field]))
  const values = new Map<string, PhpRecord | null>()
  for (const row of rows) {
    const definition = definitions.get(row.fieldId)
    let value: PhpRecord | null
    if (!isDocument(row.value)) value = null
    else if (definition) value = followTemplate(definition.content, careerValue(definition.content, row.value, context.definition), context.definition)
    else value = normalizeFieldDocument(row.value, context.definition)
    if (value !== null && storedAccepted(row.value)) value = { ...value, attrs: { ...(isPhpArray(value.attrs) ? (value.attrs as PhpRecord) : {}), [TEMPLATE_ACCEPTED]: true } }
    if (value !== null && teacherEdits(row.value) && !teacherEdits(value)) value = markTeacherEdits(value)
    values.set(row.fieldId, value)
  }
  return values
}

export function storedAccepted(stored: unknown): boolean {
  return isDocument(stored) && templateAccepted(stored as DocumentNode)
}

export function subjectKeepsWork(field: TemplateField, stored: unknown, definition: TemplateDefinition): boolean {
  return isDocument(stored) && profileTemplateOf(field.content, careerValue(field.content, stored, definition), definition) !== null
}

export async function profileProgress(context: ProfileContext, subjectIds: string[]): Promise<Map<string, { filled: number; total: number }>> {
  const total = profileFields(context).length
  return new Map(subjectIds.map((subjectId) => [subjectId, { filled: total, total }]))
}

export async function profileComplete(context: ProfileContext, subjectIds: string[]): Promise<Map<string, boolean>> {
  const complete = new Map<string, boolean>()
  for (const [subjectId, progress] of await profileProgress(context, subjectIds)) complete.set(subjectId, progress.filled === progress.total)
  return complete
}
