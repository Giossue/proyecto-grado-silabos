import type { TemplateField, TemplateSectionPayload } from "@/api/template"
import { questionDocument, referencedQuestions, responseKey } from "@silabos/shared/lib/formDocuments"
import { toRuntime } from "@silabos/shared/lib/conditions"
import { questionCondition, type FormQuestion, type TemplateForm } from "@silabos/shared/schemas/templateForm"

const fieldOf = (question: FormQuestion, referenced: ReadonlySet<string>): TemplateField => ({
  id: question.clave,
  key: question.clave,
  label: question.nombre,
  quien_llena: "carrera",
  content: questionDocument(question, referenced),
  ...(question.ayuda ? { help: question.ayuda } : {}),
  ...(questionCondition(question) ? { show_if: toRuntime(questionCondition(question)!, responseKey) } : {}),
  ...(question.tipo === "parrafo" && question.ajustes?.texto_inicial ? { texto_inicial: question.ajustes.texto_inicial } : {}),
  ...(question.tipo === "opciones" && question.ajustes.segun ? { segun: question.ajustes.segun } : {}),
})

export const sectionsFromForm = (form: TemplateForm): TemplateSectionPayload[] => {
  const referenced = referencedQuestions(form)
  return form.secciones.map((section) => ({ id: section.clave, key: section.clave, title: section.titulo, ...(section.descripcion ? { description: section.descripcion } : {}), orientation: "portrait", ai_reads: section.ia_puede_leer, fields: section.preguntas.map((question) => fieldOf(question, referenced)) }))
}
