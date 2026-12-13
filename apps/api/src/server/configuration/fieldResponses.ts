import { phpTrim, type PhpRecord } from "./phpValues"
import {
  adopt,
  blank,
  isDocument,
  matches,
  normalizeFieldDocument,
  plainText,
  responsesEnabled,
  responseTemplate,
  teacherOwnText,
  TemplateValidationError,
  withoutOwnOptions,
  type TemplateDefinition,
} from "./templateRuntime"
import { openShape, teacherEdits, writtenValue } from "./teacherText"

export function documentIsEmpty(value: unknown, definition: TemplateDefinition): boolean {
  return !isDocument(value) || phpTrim(plainText(value, definition)) === ""
}

export function fieldResponseNormalize(template: unknown, value: unknown, definition: TemplateDefinition, attribute = "value", definitionContent: unknown = null): PhpRecord {
  const held = writtenValue(template, value)
  if (teacherEdits(template)) return teacherOwnText(template, held, definition, attribute, definitionContent)
  const document = normalizeFieldDocument(held, definition, attribute)
  if (!responsesEnabled(definition)) return document
  const shaped = withoutOwnOptions(responseTemplate(normalizeFieldDocument(openShape(template), definition))) as PhpRecord
  if (blank(document)) return shaped
  if (!matches(shaped, document, "answer")) {
    throw new TemplateValidationError({ [attribute]: ["Complete solo los espacios de respuesta. El texto, los encabezados y la estructura los define Administración."] })
  }
  return withoutOwnOptions(adopt(shaped, document, false)) as PhpRecord
}
