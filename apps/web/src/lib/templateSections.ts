import type { TemplateField, TemplateSectionPayload } from "@/api/template"
import { questionDocument, responseKey } from "@silabos/shared/lib/formDocuments"
import type { FormQuestion, TemplateForm } from "@silabos/shared/schemas/templateForm"

const fieldOf = (question: FormQuestion): TemplateField => ({
  id: question.clave,
  key: question.clave,
  label: question.nombre,
  quien_llena: "carrera",
  content: questionDocument(question),
  ...(question.ayuda ? { help: question.ayuda } : {}),
  ...(question.mostrar_si ? { show_if: { response: responseKey(question.mostrar_si.pregunta), options: question.mostrar_si.opciones } } : {}),
  ...(question.tipo === "parrafo" && question.ajustes?.texto_inicial ? { texto_inicial: question.ajustes.texto_inicial } : {}),
  ...(question.tipo === "opciones" && question.ajustes.segun ? { segun: question.ajustes.segun } : {}),
})

export const sectionsFromForm = (form: TemplateForm): TemplateSectionPayload[] =>
  form.secciones.map((section) => ({ id: section.clave, key: section.clave, title: section.titulo, orientation: "portrait", ai_reads: section.ia_puede_leer, fields: section.preguntas.map(fieldOf) }))
