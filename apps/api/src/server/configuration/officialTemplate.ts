import officialJson from "./officialTemplate.json"
import type { PhpRecord } from "./phpValues"
import { prepareDraft, validatedSections, type DraftSection } from "./templateDraft"
import { DEFINITION_KEYS, defineTemplate } from "./templateDefinition"
import type { TemplateDefinition } from "./templateRuntime"
import { withHiddenLabels } from "./templatePresentation"

function officialInput(): PhpRecord {
  return prepareDraft(structuredClone(officialJson) as unknown as PhpRecord)
}

export function officialSections(): DraftSection[] {
  return validatedSections(officialInput())
}

let official: TemplateDefinition | null = null

export function officialDefinition(): TemplateDefinition {
  if (official !== null) return official
  const input = officialInput()
  const picked = Object.fromEntries(Object.entries(input).filter(([key]) => DEFINITION_KEYS.includes(key)))
  const sections = validatedSections(input)
  const sources = sections.map((section) => ({ key: section.key, fields: section.fields.map((field) => ({ key: field.key, quien_llena: field.responsible, content: field.content })) }))
  const hidden = sections.flatMap((section) => section.fields.filter((field) => field.label_in_document === false).map((field) => field.key))
  official = withHiddenLabels(defineTemplate(picked, sources), hidden)
  return official
}
