import { canonicalJson } from "../documents/canonicalJson"
import { requestInput, type PhpArray } from "../http/input"
import { apiJson, validationError } from "../http/responses"
import { isRecord, list, phpShape, record, type PhpRecord } from "./phpValues"
import { contentForField, DraftRequest, prepareDraft, toRuntime, validatedSections, type DraftSection } from "./templateDraft"
import type { SyllabusTemplate } from "./templatePresentation"
import { boundTemplate, FORBIDDEN, managesTemplates, templateExport, type TemplateReadDeps } from "./templateReads"
import { normalizeFieldDocument, TemplateValidationError, type TemplateDefinition } from "./templateRuntime"
import { withoutCatalogs } from "./templateNotation"
import { errorsInSpanish, repeatedKeys, templateFromAnyLanguage, templateInSpanish } from "./templateSpanish"

type Part = { kind: "section"; key: string; index: number } | { kind: "table"; key: string }
type Draft = { request: DraftRequest; definition: TemplateDefinition; sections: DraftSection[]; document: PhpRecord }

const WHICH = "Indique la sección («section») o la tabla («table») del borrador."
const NO_DRAFT = "Envíe el borrador del editor en «block_draft»."
const NO_SECTION = "El borrador no tiene esa sección."
const NO_TABLE = "El borrador no tiene esa tabla."
const NOT_AN_OBJECT = "Escriba el bloque como un objeto JSON."
const EXPORT_REQUEST = new Request("http://localhost/")

export async function templateBlockCode(request: Request, templateId: string, deps: TemplateReadDeps): Promise<Response> {
  const original = request.clone()
  const input = await requestInput(request)
  const bound = await boundTemplate(original, templateId, deps)
  if (bound instanceof Response) return bound
  if (!managesTemplates(bound.session)) return apiJson({ message: FORBIDDEN }, 403)
  return templateBlockCodeOf(input, bound.template)
}

export async function templateBlockCodeOf(raw: PhpArray, template: SyllabusTemplate): Promise<Response> {
  const input = record(toRuntime(raw))
  if (!isRecord(input.block_draft)) return validationError({ block_draft: [NO_DRAFT] })
  try {
    const draft = draftOf(input.block_draft, template)
    const part = partOf(input, draft)
    if (part instanceof Response) return part
    if (!Object.prototype.hasOwnProperty.call(input, "block_source")) return apiJson(phpShape({ code: codeOf(draft.document, part), catalog: catalogOf(draft.document) }))
    if (!isRecord(input.block_source)) return validationError({ block_source: [NOT_AN_OBJECT] })
    return await applied(template, draft, part, input.block_source, isRecord(input.block_catalog) ? input.block_catalog : catalogOf(draft.document))
  } catch (error) {
    if (error instanceof TemplateValidationError) return validationError(errorsInSpanish(error.errors))
    throw error
  }
}

function draftOf(raw: PhpRecord, template: SyllabusTemplate): Draft {
  const request = new DraftRequest(prepareDraft(raw), template.definition)
  const definition = request.definition()
  const sections = validatedSections(request.input).map((section) => ({ ...section, fields: section.fields.map((field) => ({ ...field, content: stored(field.responsible, field.content, definition) })) }))
  return { request, definition, sections, document: templateExport(EXPORT_REQUEST, asTemplate(template, definition, sections), definition) }
}

function stored(responsible: string, content: PhpRecord, definition: TemplateDefinition): PhpRecord {
  try {
    return contentForField(responsible, normalizeFieldDocument(content, definition))
  } catch (error) {
    if (error instanceof TemplateValidationError) return content
    throw error
  }
}

function asTemplate(template: SyllabusTemplate, definition: TemplateDefinition, sections: DraftSection[]): SyllabusTemplate {
  return {
    id: template.id,
    modifiedAt: template.modifiedAt,
    definition,
    sections: sections.map((section, s) => ({
      id: `section-${s}`,
      key: section.key,
      title: section.title,
      orientation: section.orientation,
      position: s + 1,
      blocks: section.fields.map((field, f) => ({
        id: `block-${s}-${f}`,
        key: field.key,
        title: field.label ?? "",
        position: f + 1,
        fields: [{ id: `field-${s}-${f}`, blockId: `block-${s}-${f}`, key: field.key, label: field.label ?? "", responsible: field.responsible, content: field.content }],
      })),
    })),
  }
}

function partOf(input: PhpRecord, draft: Draft): Part | Response {
  if (typeof input.section === "string") {
    const index = draft.sections.findIndex((section) => section.key === input.section)
    return index < 0 ? validationError({ section: [NO_SECTION] }) : { kind: "section", key: input.section, index }
  }
  if (typeof input.table === "string") {
    return Object.prototype.hasOwnProperty.call(draft.definition.blocks, input.table) ? { kind: "table", key: input.table } : validationError({ table: [NO_TABLE] })
  }
  return validationError({ part: [WHICH] })
}

function codeOf(document: PhpRecord, part: Part): unknown {
  return part.kind === "section" ? list(document.secciones)[part.index] : record(document.tablas)[part.key]
}

function catalogOf(document: PhpRecord): PhpRecord {
  return { colores: record(document.colores ?? {}), estilos: record(document.estilos ?? {}) }
}

function resolved(part: Part, code: PhpRecord, catalog: PhpRecord): unknown {
  const holder = part.kind === "section" ? { secciones: [code] } : { tablas: { [part.key]: code } }
  const plain = withoutCatalogs(templateFromAnyLanguage({ colores: catalog.colores ?? {}, estilos: catalog.estilos ?? {}, ...holder }))
  const spanish = templateInSpanish(part.kind === "section" ? { sections: plain.sections } : { blocks: plain.blocks })
  return part.kind === "section" ? list(spanish.secciones)[0] : record(spanish.tablas)[part.key]
}

function replaced(document: PhpRecord, part: Part, code: unknown): PhpRecord {
  if (part.kind === "table") return { ...document, tablas: { ...record(document.tablas), [part.key]: code } }
  return { ...document, secciones: list(document.secciones).map((section, index) => (index === part.index ? code : section)) }
}

function repeatedIn(part: Part, code: PhpRecord): Record<string, string[]> {
  if (part.kind === "table") return {}
  const found = repeatedKeys({ secciones: [code] })
  return Object.fromEntries(Object.entries(found).map(([path, messages]) => [path.replace(/^secciones\.0/, `secciones.${part.index}`), messages]))
}

async function errorsOf(document: PhpRecord, template: SyllabusTemplate): Promise<{ request: DraftRequest; errors: Record<string, string[]> }> {
  const request = new DraftRequest(prepareDraft(document), template.definition)
  return { request, errors: errorsInSpanish(await request.errors()) }
}

function added(errors: Record<string, string[]>, before: Record<string, string[]>): Record<string, string[]> {
  return Object.fromEntries(
    Object.entries(errors)
      .map(([path, messages]): [string, string[]] => [path, messages.filter((message) => !(before[path] ?? []).includes(message))])
      .filter(([, messages]) => messages.length > 0),
  )
}

async function applied(template: SyllabusTemplate, draft: Draft, part: Part, code: PhpRecord, catalog: PhpRecord): Promise<Response> {
  const repeated = repeatedIn(part, code)
  if (Object.keys(repeated).length > 0) return validationError(repeated)
  const baseline = await errorsOf(draft.document, template)
  const changed = await errorsOf(replaced(draft.document, part, resolved(part, code, catalog)), template)
  const fresh = added(changed.errors, baseline.errors)
  if (Object.keys(fresh).length > 0) return validationError(fresh)
  const definition = changed.request.validDefinition()
  if (definition === null) return validationError(changed.errors)
  const before = baseline.request.validDefinition() ?? draft.definition
  const sections = storedSections(changed.request, definition)
  if (part.kind === "table") {
    const block = definition.blocks[part.key]
    const fields = Object.fromEntries(
      sections.flatMap((section) => section.fields).filter((field) => holds(field.content, part.key)).map((field) => [field.key, field.content]),
    )
    return apiJson(phpShape({ table: { kind: part.key, definition: block, fields, changed: canonicalJson(block) !== canonicalJson(before.blocks[part.key]) } }))
  }
  const section = sectionPayload(sections[part.index]!, changed.request)
  const previous = sectionPayload(storedSections(baseline.request, before)[part.index]!, baseline.request)
  return apiJson(phpShape({ section: { ...section, changed: canonicalJson(section) !== canonicalJson(previous) } }))
}

function storedSections(request: DraftRequest, definition: TemplateDefinition): DraftSection[] {
  return validatedSections(request.input).map((section) => ({
    ...section,
    fields: section.fields.map((field) => ({ ...field, content: contentForField(field.responsible, normalizeFieldDocument(field.content, definition)) })),
  }))
}

function sectionPayload(section: DraftSection, request: DraftRequest): PhpRecord {
  const conditions = request.fieldConditions()
  return {
    key: section.key,
    title: section.title,
    orientation: section.orientation,
    fields: section.fields.map((field) => ({
      key: field.key,
      label: field.label ?? "",
      quien_llena: field.responsible,
      content: field.content,
      ...(field.key in conditions ? { show_if: conditions[field.key] } : {}),
      ...(request.hiddenLabels().includes(field.key) ? { label_in_document: false } : {}),
      ...(field.help === undefined ? {} : { help: field.help }),
    })),
  }
}

function holds(node: unknown, kind: string): boolean {
  const found = record(node)
  if (found.type === "documentBlock") return record(found.attrs).kind === kind
  return list(found.content ?? []).some((child) => holds(child, kind))
}
