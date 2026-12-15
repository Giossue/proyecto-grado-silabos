import type { TemplateField } from "@/api/template"
import { isBlank } from "@/components/domain/configuration/templateDraftState"
import { cardOf, type Question } from "@/components/domain/configuration/templateFormModel"
import { responseScale } from "@silabos/shared/lib/responseKinds"
import type { FormQuestion, SystemRule, TemplateForm } from "@silabos/shared/schemas/templateForm"

const CHOICE_TYPES = new Set(["opciones", "casillas", "desplegable"])
const SIMPLE_TYPES = new Set(["corta", "parrafo", "lista", "numero", "fecha", "hora", "tabla"])

const settingsOf = (question: Question, segun: SystemRule | undefined): Pick<FormQuestion, "ajustes"> => {
  const type = question.type.id
  if (CHOICE_TYPES.has(type)) return { ajustes: { opciones: question.options.map((option) => option.title), ...(type === "opciones" && segun ? { segun } : {}) } } as Pick<FormQuestion, "ajustes">
  if (type === "escala" && question.attrs) {
    const scale = responseScale(question.attrs)
    return { ajustes: { desde: scale.min, hasta: scale.max, ...(scale.minLabel.trim() ? { etiqueta_desde: scale.minLabel } : {}), ...(scale.maxLabel.trim() ? { etiqueta_hasta: scale.maxLabel } : {}) } } as Pick<FormQuestion, "ajustes">
  }
  if (type === "corta" && question.attrs?.textRule) {
    const { textRule: regla, textValue: valor, textMessage: mensaje } = question.attrs
    return { ajustes: { validacion: { regla, ...(valor ? { valor } : {}), ...(mensaje ? { mensaje } : {}) } } } as Pick<FormQuestion, "ajustes">
  }
  if (type === "tabla") return { ajustes: { cuadricula: question.attrs?.table } } as Pick<FormQuestion, "ajustes">
  if (type === "numero" && question.attrs?.decimals) return { ajustes: { decimales: true } } as Pick<FormQuestion, "ajustes">
  if (type === "lista" && (question.attrs?.minEntries || question.attrs?.maxEntries)) {
    const { minEntries: minimo, maxEntries: maximo } = question.attrs
    return { ajustes: { ...(minimo ? { minimo } : {}), ...(maximo ? { maximo } : {}) } } as Pick<FormQuestion, "ajustes">
  }
  return {}
}

const convertible = (question: Question): boolean => SIMPLE_TYPES.has(question.type.id) || CHOICE_TYPES.has(question.type.id) || question.type.id === "escala"

type SourceField = Pick<TemplateField, "key" | "label" | "quien_llena" | "content" | "help" | "show_if" | "texto_inicial" | "segun">
type SourceSection = { key: string; title: string; ai_reads?: boolean; fields: SourceField[] }

type Source = { key: string; titles: Map<string, string> }

const sourcesOf = (sections: SourceSection[]): Map<string, Source> =>
  new Map(
    sections.flatMap((section) =>
      section.fields.flatMap((field) => {
        const card = cardOf({ id: field.key, ...field })
        const id = card.kind === "pregunta" ? card.question.attrs?.id : undefined
        return card.kind === "pregunta" && id && CHOICE_TYPES.has(card.question.type.id) ? [[id, { key: field.key, titles: new Map(card.question.options.map((option) => [option.const, option.title])) }] as const] : []
      }),
    ),
  )

const conditionOfField = ({ show_if }: SourceField, sources: Map<string, Source>): Pick<FormQuestion, "mostrar_si"> => {
  const source = show_if ? sources.get(show_if.response) : undefined
  const opciones = source ? show_if!.options.flatMap((option) => source.titles.get(option) ?? []) : []
  return source && opciones.length > 0 ? { mostrar_si: { pregunta: source.key, opciones } } : {}
}

const textOfField = ({ texto_inicial }: SourceField, question: Question): Pick<FormQuestion, "ajustes"> =>
  question.type.id === "parrafo" && texto_inicial && !isBlank(texto_inicial) ? ({ ajustes: { texto_inicial } } as Pick<FormQuestion, "ajustes">) : {}

export const formFromSections = (sections: SourceSection[]): TemplateForm => {
  const sources = sourcesOf(sections)
  const questionsOf = (section: SourceSection): FormQuestion[] =>
    section.fields.flatMap((field): FormQuestion[] => {
      if (field.quien_llena === "institucional") return []
      const card = cardOf({ id: field.key, ...field })
      if (card.kind !== "pregunta" || !convertible(card.question)) return []
      const help = field.help?.trim()
      return [{
        clave: field.key,
        nombre: field.label,
        tipo: card.question.type.id,
        obligatoria: card.question.required,
        ...(help ? { ayuda: help } : {}),
        ...settingsOf(card.question, field.segun),
        ...textOfField(field, card.question),
        ...conditionOfField(field, sources),
      } as FormQuestion]
    })
  return { secciones: sections.map((section) => ({ clave: section.key, titulo: section.title, ia_puede_leer: section.ai_reads !== false, preguntas: questionsOf(section) })) }
}
