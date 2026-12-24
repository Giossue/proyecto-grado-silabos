import { formQuestions, questionCondition, type TemplateForm } from "@silabos/shared/schemas/templateForm"
import { isRecord, record, type PhpRecord } from "../configuration/phpValues"
import type { TemplateField } from "../configuration/templatePresentation"
import { INSTITUTIONAL, type TemplateDefinition } from "../configuration/templateRuntime"

const IDENTIFICATION_BLOCK = "identificacion"
const DISABILITY_VALUE = "disability"
const DISABILITY_SCHEMA = /disabilit|discapacidad/i

export const mentionsDisability = (text: string): boolean => DISABILITY_SCHEMA.test(text)

function protectedBlock(attrs: PhpRecord, definition: TemplateDefinition): boolean {
  const kind = attrs.kind
  if (typeof kind !== "string" || kind === IDENTIFICATION_BLOCK || !Object.prototype.hasOwnProperty.call(definition.blocks, kind)) return true
  return DISABILITY_VALUE in record(attrs.value) || DISABILITY_SCHEMA.test(JSON.stringify(record(definition.blocks[kind]).value ?? null))
}

export function holdsDisabilityData(document: unknown, definition: TemplateDefinition): boolean {
  if (typeof document === "string") return document.includes("data-block")
  if (Array.isArray(document)) return document.some((child) => holdsDisabilityData(child, definition))
  if (!isRecord(document)) return false
  if (document.type === "documentBlock" && protectedBlock(record(document.attrs), definition)) return true
  return holdsDisabilityData(document.content ?? null, definition)
}

export function aiReadableFields(definition: TemplateDefinition, fields: TemplateField[], allowedKeys: ReadonlySet<string>): TemplateField[] {
  return fields.filter((field) => allowedKeys.has(field.key) && field.responsible !== INSTITUTIONAL && !holdsDisabilityData(field.content, definition))
}

export function aiReadableQuestions(form: TemplateForm): Set<string> {
  const personal = new Set<string>()
  const readable = new Set<string>()
  for (const { section, question } of formQuestions(form)) {
    const { clave, nombre, ayuda, ajustes } = question
    const sources = questionCondition(question)?.reglas.flatMap((rule) => rule.pregunta ?? []) ?? []
    const asksDisability = DISABILITY_SCHEMA.test(JSON.stringify([section.titulo, clave, nombre, ayuda, ajustes]))
    if (asksDisability || sources.some((source) => personal.has(source))) personal.add(clave)
    else if (section.ia_puede_leer) readable.add(clave)
  }
  return readable
}
