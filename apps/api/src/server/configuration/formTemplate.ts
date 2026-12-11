import { formConditions, initialText, questionDocument } from "@silabos/shared/lib/formDocuments"
import { isFixedTable, syllabusForm, systemRule } from "@silabos/shared/lib/systemRules"
import { formQuestions, templateFormSchema, type FormSection, type TemplateForm } from "@silabos/shared/schemas/templateForm"
import { withFieldHelp, type SyllabusTemplate, type TemplateBlock, type TemplateField, type TemplateSection } from "./templatePresentation"
import { INSTITUTIONAL, type TemplateDefinition } from "./templateRuntime"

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
  return withFieldHelp({ ...kept, ...(Object.keys(conditions).length > 0 ? { field_conditions: conditions } : {}), response_policy: "protected", teacher_fields: questions.filter((question) => !isFixedTable(question)).map(({ clave }) => clave) }, help)
}

type QuestionExtras = Pick<TemplateField, "initialText" | "rule">

export function questionExtras(form: TemplateForm): Map<string, QuestionExtras> {
  return new Map(
    formQuestions(form).map(({ question }) => {
      const [text, rule] = [initialText(question), systemRule(question)]
      return [question.clave, { ...(text === null ? {} : { initialText: text }), ...(rule === null ? {} : { rule }) }] as const
    }),
  )
}

function questionBlocks(section: FormSection, extras: ReturnType<typeof questionExtras>): TemplateBlock[] {
  return section.preguntas.map((question, index) => ({
    id: question.clave,
    key: question.clave,
    title: question.nombre,
    position: index + 1,
    fields: [{ id: question.clave, blockId: question.clave, key: question.clave, label: question.nombre, responsible: isFixedTable(question) ? INSTITUTIONAL : TEACHER, content: questionDocument(question), ...extras.get(question.clave) }],
  }))
}

export function formTemplate({ id, modifiedAt, definition }: Omit<SyllabusTemplate, "sections" | "form">, form: TemplateForm): SyllabusTemplate {
  const extras = questionExtras(form)
  const sections = form.secciones.map(
    (section, index): TemplateSection => ({ id: section.clave, key: section.clave, title: section.titulo, orientation: "portrait", position: index + 1, blocks: questionBlocks(section, extras) }),
  )
  return { id, modifiedAt, definition: formDefinition(definition, form), sections, form }
}

export function hasSystemRules(template: SyllabusTemplate): boolean {
  return template.form !== undefined && formQuestions(template.form).some(({ question }) => systemRule(question) !== null)
}

export function templateFor(template: SyllabusTemplate, data: Record<string, string>): SyllabusTemplate {
  return template.form !== undefined && hasSystemRules(template) ? formTemplate(template, syllabusForm(template.form, data)) : template
}
