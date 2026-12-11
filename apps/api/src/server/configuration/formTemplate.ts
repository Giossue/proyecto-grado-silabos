import { formConditions, initialText, questionDocument } from "@silabos/shared/lib/formDocuments"
import { formQuestions, templateFormSchema, type FormSection, type TemplateForm } from "@silabos/shared/schemas/templateForm"
import { withFieldHelp, type SyllabusTemplate, type TemplateBlock, type TemplateSection } from "./templatePresentation"
import type { TemplateDefinition } from "./templateRuntime"

const TEACHER = "docente"
const BUILDER_KEYS = ["field_conditions", "required_sections"]

export function storedForm(stored: unknown): TemplateForm {
  const form = templateFormSchema.safeParse(stored)
  return form.success ? form.data : { secciones: [] }
}

function formDefinition(definition: TemplateDefinition, form: TemplateForm): TemplateDefinition {
  const questions = formQuestions(form).map(({ question }) => question)
  const help = Object.fromEntries(questions.flatMap(({ clave, ayuda }) => (ayuda === undefined ? [] : [[clave, ayuda]])))
  const kept = Object.fromEntries(Object.entries(definition).filter(([key]) => !BUILDER_KEYS.includes(key))) as TemplateDefinition
  const conditions = formConditions(form)
  return withFieldHelp({ ...kept, ...(Object.keys(conditions).length > 0 ? { field_conditions: conditions } : {}), response_policy: "protected", teacher_fields: questions.map(({ clave }) => clave) }, help)
}

export function initialTexts(form: TemplateForm): Map<string, { initialText: unknown }> {
  return new Map(
    formQuestions(form).flatMap(({ question }) => {
      const text = initialText(question)
      return text === null ? [] : [[question.clave, { initialText: text }] as const]
    }),
  )
}

function questionBlocks(section: FormSection, texts: ReturnType<typeof initialTexts>): TemplateBlock[] {
  return section.preguntas.map((question, index) => ({
    id: question.clave,
    key: question.clave,
    title: question.nombre,
    position: index + 1,
    fields: [{ id: question.clave, blockId: question.clave, key: question.clave, label: question.nombre, responsible: TEACHER, content: questionDocument(question), ...texts.get(question.clave) }],
  }))
}

export function formTemplate({ id, modifiedAt, definition }: Omit<SyllabusTemplate, "sections">, form: TemplateForm): SyllabusTemplate {
  const texts = initialTexts(form)
  const sections = form.secciones.map(
    (section, index): TemplateSection => ({ id: section.clave, key: section.clave, title: section.titulo, orientation: "portrait", position: index + 1, blocks: questionBlocks(section, texts) }),
  )
  return { id, modifiedAt, definition: formDefinition(definition, form), sections }
}
