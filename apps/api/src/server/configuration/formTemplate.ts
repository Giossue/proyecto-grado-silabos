import { formConditions, initialText, questionDocument, referencedQuestions } from "@silabos/shared/lib/formDocuments"
import { isFixedTable } from "@silabos/shared/lib/fixedTable"
import { librarySections } from "@silabos/shared/lib/tableBooks"
import { formQuestions, templateFormSchema, type FormSection, type TemplateForm } from "@silabos/shared/schemas/templateForm"
import { versionOf } from "../http/contentVersion"
import { deepFreeze } from "../shared/frozen"
import { withFieldHelp, type SyllabusTemplate, type TemplateBlock, type TemplateSection } from "./templatePresentation"
import { INSTITUTIONAL, type TemplateDefinition } from "./templateRuntime"

const TEACHER = "docente"
const BUILDER_KEYS = ["field_conditions", "required_sections"]

const checkedForms = new WeakMap<object, TemplateForm | null>()

function checkedForm(stored: unknown): TemplateForm | null {
  const lasting = typeof stored === "object" && stored !== null && Object.isFrozen(stored)
  const known = lasting ? checkedForms.get(stored) : undefined
  if (known !== undefined) return known
  const parsed = templateFormSchema.safeParse(stored)
  const form = parsed.success ? deepFreeze(parsed.data) : null
  if (lasting) checkedForms.set(stored, form)
  return form
}

export function storedForm(stored: unknown): TemplateForm {
  return checkedForm(stored) ?? { secciones: [] }
}

export const formVersion = (stored: unknown): string => versionOf(storedForm(stored))

export class StoredFormInvalid extends Error {
  constructor() {
    super("El formulario guardado de la plantilla no pasa la validación; no se tocan las respuestas.")
  }
}

export function writableForm(stored: unknown): TemplateForm {
  const form = checkedForm(stored)
  if (form === null) throw new StoredFormInvalid()
  return form
}

function formDefinition(definition: TemplateDefinition, form: TemplateForm): TemplateDefinition {
  const questions = formQuestions(form).map(({ question }) => question)
  const help = Object.fromEntries(questions.flatMap(({ clave, ayuda }) => (ayuda === undefined ? [] : [[clave, ayuda]])))
  const kept = Object.fromEntries(Object.entries(definition).filter(([key]) => !BUILDER_KEYS.includes(key))) as TemplateDefinition
  const conditions = formConditions(form)
  return withFieldHelp({ ...kept, ...(Object.keys(conditions).length > 0 ? { field_conditions: conditions } : {}), library_sections: librarySections(form), response_policy: "protected", teacher_fields: questions.filter((question) => !isFixedTable(question)).map(({ clave }) => clave) }, help)
}

function questionBlocks(section: FormSection, referenced: ReadonlySet<string>): TemplateBlock[] {
  const texts = new Map(section.preguntas.map((question) => [question.clave, initialText(question)]))
  return section.preguntas.map((question, index) => ({
    id: question.clave,
    key: question.clave,
    title: question.nombre,
    position: index + 1,
    fields: [{ id: question.clave, blockId: question.clave, key: question.clave, label: question.nombre, responsible: isFixedTable(question) ? INSTITUTIONAL : TEACHER, content: questionDocument(question, referenced), ...(texts.get(question.clave) ? { initialText: texts.get(question.clave) } : {}) }],
  }))
}

export function formTemplate({ id, modifiedAt, definition }: Omit<SyllabusTemplate, "sections" | "form">, form: TemplateForm): SyllabusTemplate {
  const referenced = referencedQuestions(form)
  const sections = form.secciones.map(
    (section, index): TemplateSection => ({ id: section.clave, key: section.clave, title: section.titulo, ...(section.descripcion ? { description: section.descripcion } : {}), orientation: "portrait", position: index + 1, blocks: questionBlocks(section, referenced) }),
  )
  return { id, modifiedAt, definition: formDefinition(definition, form), sections, form }
}

