import { storedForm, templateFor } from "../configuration/formTemplate"
import { embeddedLogos } from "../configuration/institutionalLogos"
import type { LogoStore } from "../shared/logoStore"
import { isPhpArray, list, phpCount, record, type PhpRecord } from "../configuration/phpValues"
import { conditionResponses, conditionShows, evaluateConditions, clearHidden, type Answers } from "../configuration/responseConditions"
import { labelInDocument, resolveVariables, type SyllabusTemplate } from "../configuration/templatePresentation"
import { fieldConditions, INSTITUTIONAL, normalizeFieldDocument, resolveDocument, withoutOwnOptionsDocument, type TemplateDefinition } from "../configuration/templateRuntime"
import { dataGet, identificationOf, type IdentificationSource } from "../syllabus/identificationCard"
import { failModelNotFound } from "../http/failures"
import { MODELS } from "../http/models"
import { TEMPLATE_NAME } from "../syllabus/convocations"
import { answerDocuments } from "@silabos/shared/lib/formDocuments"
import { acceptedAnswers } from "@silabos/shared/lib/templateAnswers"
import { chosenDate } from "../syllabus/snapshotDocuments"
import type { StoredAnswers } from "../syllabus/teacherAnswersStore"

export const SNAPSHOT_VERSION = 10

export interface SnapshotSource extends StoredAnswers {
  template(): Promise<SyllabusTemplate | null>
  identification(syllabusId: string): Promise<IdentificationSource>
  /** Fecha de entrega que eligió el docente (AAAA-MM-DD), o null. */
  deliveryDate?(syllabusId: string): Promise<string | null>
  wordDocument?(templateId: string): Promise<{ id: string; sha256: string } | null>
  logos: LogoStore
}

const CONDITION_ATTR = "showIf"
const LINES = ["paragraph", "heading", "listItem"]
const CELLS = ["tableCell", "tableHeader"]
const LISTS = ["bulletList", "orderedList"]

type SnapshotField = { definition_id: string; key: string; label: string; quien_llena: string; document: unknown; value?: unknown; label_in_document?: false }
type SnapshotSection = { key: string; title: string; orientation: string; fields: SnapshotField[] }

function onlyHidden(node: unknown, answers: Answers): boolean {
  const responses = conditionResponses(node)
  return responses.length > 0 && responses.every((attrs) => isPhpArray(attrs[CONDITION_ATTR]) && !conditionShows(attrs[CONDITION_ATTR], answers))
}

function emptyContent(content: unknown): boolean {
  return content === undefined || content === null || (isPhpArray(content) && phpCount(content) === 0)
}

export function withoutHiddenLines(node: unknown, answers: Answers): unknown {
  if (!isPhpArray(node) || !isPhpArray(record(node).content) || Array.isArray(node)) return node
  const content: unknown[] = []
  for (const child of list(record(node).content)) {
    if (!isPhpArray(child) || Array.isArray(child)) {
      content.push(child)
      continue
    }
    const type = record(child).type
    if (typeof type === "string" && CELLS.includes(type) && onlyHidden(child, answers)) {
      content.push({ ...record(child), content: [{ type: "paragraph" }] })
      continue
    }
    if (typeof type === "string" && LINES.includes(type) && onlyHidden(child, answers)) continue
    const kept = withoutHiddenLines(child, answers)
    if (typeof type === "string" && LISTS.includes(type) && !emptyContent(record(child).content) && isPhpArray(kept) && emptyContent(record(kept).content)) continue
    content.push(kept)
  }
  return { ...record(node), content }
}

export function visibleSections(sections: SnapshotSection[], conditions: Record<string, PhpRecord>): SnapshotSection[] {
  const fields = sections.flatMap((section) => section.fields.map((field) => ({ key: String(field.key ?? ""), document: field.document ?? null })))
  const conditional = fields.some((field) => conditionResponses(field.document).some((attrs) => attrs[CONDITION_ATTR] !== undefined && attrs[CONDITION_ATTR] !== null))
  if (Object.keys(conditions).length === 0 && !conditional) return sections
  const result = evaluateConditions(fields, conditions)
  const visible: SnapshotSection[] = []
  for (const section of sections) {
    const kept: SnapshotField[] = []
    for (const field of section.fields) {
      if (result.hidden.has(String(field.key ?? ""))) continue
      kept.push(field.document === undefined || field.document === null ? field : { ...field, document: withoutHiddenLines(clearHidden(field.document, result.answers), result.answers) })
    }
    if (kept.length === 0 && section.fields.length > 0) continue
    visible.push({ ...section, fields: kept })
  }
  return visible
}

function templateSections(template: SyllabusTemplate, values: Map<string, unknown>, definition: TemplateDefinition): SnapshotSection[] {
  return template.sections.map((section) => ({
    key: section.key,
    title: section.title,
    orientation: section.orientation,
    fields: section.blocks.flatMap((block) =>
      block.fields.map((field) => {
        const stored = field.responsible === INSTITUTIONAL ? field.content : values.has(field.id) ? values.get(field.id) : field.content
        return {
          definition_id: field.id,
          key: field.key,
          label: field.label,
          quien_llena: field.responsible,
          document: withoutOwnOptionsDocument(normalizeFieldDocument(stored, definition)),
          ...labelInDocument(definition, field.key),
        }
      }),
    ),
  }))
}

export async function buildSyllabusSnapshot(syllabusId: string, source: SnapshotSource): Promise<PhpRecord> {
  const stored = await source.template()
  if (stored === null) failModelNotFound(MODELS.template)
  const form = storedForm(await source.templateForm())
  const answers = acceptedAnswers(form, await source.storedAnswers(syllabusId))
  const card = await source.identification(syllabusId)
  const identification = identificationOf(card)
  const deliveryDate = (await source.deliveryDate?.(syllabusId)) ?? null
  const submittedOn = chosenDate(deliveryDate)
  const variables = resolveVariables(stored.definition, { identification, academic_context: card.context, ...(submittedOn === null ? {} : { approval: { submitted_on: submittedOn } }) })
  const template = templateFor(stored, variables)
  const definition = template.definition
  const wordDocument = (await source.wordDocument?.(template.id)) ?? null
  const facultyId = dataGet(card.context, "career.faculty_id")
  const structure = templateSections(template, answerDocuments(form, answers), definition)
  const sections = visibleSections(structure, fieldConditions(definition)).map((section) => ({
    ...section,
    fields: section.fields.map((field) => ({ ...field, value: resolveDocument(record(field.document), variables, definition) })),
  }))
  return {
    schema_version: SNAPSHOT_VERSION,
    template_id: template.id,
    template_name: TEMPLATE_NAME,
    template_definition: definition,
    academic_context: card.context,
    logos: await embeddedLogos(typeof facultyId === "string" ? facultyId : null, source.logos),
    identification,
    template_variables: variables,
    sections,
    form,
    answers,
    ...(deliveryDate === null ? {} : { delivery_date: deliveryDate }),
    ...(wordDocument === null ? {} : { word_document: wordDocument }),
  }
}
