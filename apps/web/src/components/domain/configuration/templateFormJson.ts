import type { TemplateField } from "@/api/template"
import { isBlank } from "@/components/domain/configuration/templateDraftState"
import { cardOf, type Question } from "@/components/domain/configuration/templateFormModel"
import { asSimple, runtimeRulesOf, systemDatum, takesOptions, takesValue, type Condition, type ConditionRule } from "@silabos/shared/lib/conditions"
import { responseScale } from "@silabos/shared/lib/responseKinds"
import type { FormQuestion, TemplateForm } from "@silabos/shared/schemas/templateForm"

const CHOICE_TYPES = new Set(["casillas", "desplegable"])
const RULE_SOURCE_TYPES = new Set(["corta", "numero", "escala"])
const SIMPLE_TYPES = new Set(["corta", "parrafo", "lista", "numero", "fecha", "hora", "tabla"])

const settingsOf = (question: Question): Pick<FormQuestion, "ajustes"> => {
  const type = question.type.id
  if (CHOICE_TYPES.has(type)) return { ajustes: { opciones: question.options.map((option) => option.title), } } as Pick<FormQuestion, "ajustes">
  if (type === "escala" && question.attrs) {
    const scale = responseScale(question.attrs)
    return { ajustes: { desde: scale.min, hasta: scale.max, ...(scale.minLabel.trim() ? { etiqueta_desde: scale.minLabel } : {}), ...(scale.maxLabel.trim() ? { etiqueta_hasta: scale.maxLabel } : {}) } } as Pick<FormQuestion, "ajustes">
  }
  if (type === "corta" && question.attrs?.textRule) {
    const { textRule: regla, textValue: valor, textMessage: mensaje } = question.attrs
    return { ajustes: { validacion: { regla, ...(valor ? { valor } : {}), ...(mensaje ? { mensaje } : {}) } } } as Pick<FormQuestion, "ajustes">
  }
  if (type === "tabla") return { ajustes: { cuadricula: question.attrs?.table } } as Pick<FormQuestion, "ajustes">
  if (type === "numero" && question.attrs) {
    const { decimals, minValue: minimo, maxValue: maximo } = question.attrs
    return decimals || minimo !== undefined || maximo !== undefined ? ({ ajustes: { ...(decimals ? { decimales: true } : {}), ...(minimo === undefined ? {} : { minimo }), ...(maximo === undefined ? {} : { maximo }) } } as Pick<FormQuestion, "ajustes">) : {}
  }
  if (type === "lista" && (question.attrs?.minEntries || question.attrs?.maxEntries)) {
    const { minEntries: minimo, maxEntries: maximo } = question.attrs
    return { ajustes: { ...(minimo ? { minimo } : {}), ...(maximo ? { maximo } : {}) } } as Pick<FormQuestion, "ajustes">
  }
  return {}
}

const convertible = (question: Question): boolean => SIMPLE_TYPES.has(question.type.id) || CHOICE_TYPES.has(question.type.id) || question.type.id === "escala"

type SourceField = Pick<TemplateField, "key" | "label" | "quien_llena" | "content" | "help" | "show_if" | "texto_inicial">
type SourceSection = { key: string; title: string; description?: string; ai_reads?: boolean; fields: SourceField[] }

type Source = { key: string; titles: Map<string, string> }

const sourcesOf = (sections: SourceSection[]): Map<string, Source> =>
  new Map(
    sections.flatMap((section) =>
      section.fields.flatMap((field) => {
        const card = cardOf({ id: field.key, ...field })
        const id = card.kind === "pregunta" ? card.question.attrs?.id : undefined
        return card.kind === "pregunta" && id && (CHOICE_TYPES.has(card.question.type.id) || RULE_SOURCE_TYPES.has(card.question.type.id)) ? [[id, { key: field.key, titles: new Map(card.question.options.map((option) => [option.const, option.title])) }] as const] : []
      }),
    ),
  )

const conditionOfField = ({ show_if }: SourceField, sources: Map<string, Source>): Pick<FormQuestion, "mostrar_si" | "condiciones"> => {
  if (!show_if) return {}
  const reglas: ConditionRule[] = []
  for (const rule of runtimeRulesOf(show_if)) {
    const dato = systemDatum(rule.response)
    if (dato !== null) {
      reglas.push({ dato, prueba: rule.test, ...(takesValue(rule.test) ? { valor: rule.value ?? "" } : {}) })
      continue
    }
    const source = sources.get(rule.response)
    if (!source) return {}
    const opciones = (rule.options ?? []).flatMap((option) => source.titles.get(option) ?? [])
    if (takesOptions(rule.test) && opciones.length === 0) return {}
    reglas.push({ pregunta: source.key, prueba: rule.test, ...(takesOptions(rule.test) ? { opciones } : {}), ...(takesValue(rule.test) ? { valor: rule.value ?? "" } : {}) })
  }
  const condition: Condition = { union: show_if.union ?? "o", reglas }
  const simple = asSimple(condition)
  return simple ? { mostrar_si: simple } : { condiciones: { union: condition.union, reglas } }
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
        ...settingsOf(card.question),
        ...textOfField(field, card.question),
        ...conditionOfField(field, sources),
      } as FormQuestion]
    })
  return { secciones: sections.map((section) => ({ clave: section.key, titulo: section.title, ia_puede_leer: section.ai_reads !== false, ...(section.description?.trim() ? { descripcion: section.description.trim() } : {}), preguntas: questionsOf(section) })) }
}
