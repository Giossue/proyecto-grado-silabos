import { normalizeFieldDocument, responseWithin, writable, type TemplateDefinition } from "./templateRuntime"
import type { PhpRecord } from "./phpValues"
import { isCareerField, isTeacherField, teacherOnly, teacherTemplate, templateFields, type SyllabusTemplate, type TemplateField } from "./templatePresentation"
import { markTeacherEdits } from "./teacherText"

export type ProfileContext = { template: SyllabusTemplate; definition: TemplateDefinition }

export function profileFields(context: ProfileContext): TemplateField[] {
  return templateFields(context.template).filter((field) => isCareerField(field) && !isTeacherField(field, context.definition) && writable(field.content, context.definition))
}

function withoutMarks(document: PhpRecord): PhpRecord {
  const { attrs: _marks, ...rest } = document
  void _marks
  return rest
}

function careerTemplateOf(content: unknown, definition: TemplateDefinition): PhpRecord {
  const document = withoutMarks(normalizeFieldDocument(content, definition))
  return responseWithin(document) ? document : markTeacherEdits(document)
}

export function profileTemplates(context: ProfileContext): Record<string, PhpRecord> {
  const templates: Record<string, PhpRecord> = {}
  for (const field of templateFields(context.template)) {
    if (!teacherOnly(field, context.definition)) continue
    const template = teacherTemplate(field, context.definition)
    if (template !== null) templates[field.id] = template
  }
  for (const field of profileFields(context)) templates[field.id] = careerTemplateOf(field.content, context.definition)
  return templates
}

export function profileProgress(context: ProfileContext, subjectIds: string[]): Map<string, { filled: number; total: number }> {
  const total = profileFields(context).length
  return new Map(subjectIds.map((subjectId) => [subjectId, { filled: total, total }]))
}
