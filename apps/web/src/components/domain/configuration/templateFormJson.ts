import type { TemplateField } from "@/api/template"
import { cardOf, type Question } from "@/components/domain/configuration/templateFormModel"
import { responseScale } from "@silabos/shared/lib/responseKinds"
import type { FormQuestion, TemplateForm } from "@silabos/shared/schemas/templateForm"

const CHOICE_TYPES = new Set(["opciones", "casillas", "desplegable"])
const SIMPLE_TYPES = new Set(["corta", "parrafo", "lista", "numero", "fecha", "hora", "tabla"])

const settingsOf = (question: Question): Pick<FormQuestion, "ajustes"> => {
  const type = question.type.id
  if (CHOICE_TYPES.has(type)) return { ajustes: { opciones: question.options.map((option) => option.title) } } as Pick<FormQuestion, "ajustes">
  if (type === "escala" && question.attrs) {
    const scale = responseScale(question.attrs)
    return { ajustes: { desde: scale.min, hasta: scale.max, ...(scale.minLabel.trim() ? { etiqueta_desde: scale.minLabel } : {}), ...(scale.maxLabel.trim() ? { etiqueta_hasta: scale.maxLabel } : {}) } } as Pick<FormQuestion, "ajustes">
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

type SourceField = Pick<TemplateField, "key" | "label" | "quien_llena" | "content" | "help">
type SourceSection = { key: string; title: string; fields: SourceField[] }

export const formFromSections = (sections: SourceSection[], readable: (key: string) => boolean): TemplateForm => ({
  secciones: sections.map((section) => ({
    clave: section.key,
    titulo: section.title,
    preguntas: section.fields.flatMap((field): FormQuestion[] => {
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
        ia_puede_leer: readable(field.key),
        ...settingsOf(card.question),
      } as FormQuestion]
    }),
  })),
})
