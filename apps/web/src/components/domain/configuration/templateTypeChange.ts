import type { TemplateField } from "@/api/template"
import { questionName, quotedNames } from "@/components/domain/configuration/templateConditionSources"
import { isBlank } from "@/components/domain/configuration/templateDraftState"
import { shownWith } from "@/components/domain/configuration/templateFormNesting"
import { changeType, hasOptions, losesDecimals, losesValidation, losesLimits, losesOptions, losesTable, withQuestion, type Question, type QuestionType } from "@/components/domain/configuration/templateFormModel"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

type Loss = { text: string; plural: boolean; recover: string }

const LOSSES = {
  options: { text: "las opciones", plural: true, recover: "Puede recuperarlas con Ctrl+Z." },
  table: { text: "la tabla", plural: false, recover: "Puede recuperarla con Ctrl+Z." },
  text: { text: "el texto inicial", plural: false, recover: "Puede recuperarlo con Ctrl+Z." },
  limits: { text: "el mínimo y el máximo", plural: true, recover: "Puede recuperarlos con Ctrl+Z." },
  decimals: { text: "el ajuste «Con decimales»", plural: false, recover: "Puede recuperarlo con Ctrl+Z." },
  validation: { text: "la validación de la respuesta", plural: false, recover: "Puede recuperarla con Ctrl+Z." },
} satisfies Record<string, Loss>

export type TypeChange = { content: DocumentNode; cleared: Partial<TemplateField>; dropped: string[]; dependents: string[]; warning: string | null }

const listed = (texts: string[]): string => (texts.length > 1 ? `${texts.slice(0, -1).join(", ")} y ${texts.at(-1)}` : (texts[0] ?? ""))

const warningOf = (losses: Loss[], rule: boolean, dependents: string[]): string | null => {
  const parts = [
    ...(losses.length ? [`Se ${losses.length > 1 || losses[0]!.plural ? "perderán" : "perderá"} ${listed(losses.map((loss) => loss.text))} de esta pregunta.`] : []),
    ...(rule ? ["Ya no la responderá el sistema: la responderá el docente."] : []),
    ...(dependents.length ? [`${quotedNames(dependents)} ${dependents.length > 1 ? "dejarán" : "dejará"} de depender de esta pregunta.`] : []),
  ]
  if (!parts.length) return null
  return [...parts, losses.length === 1 && parts.length === 1 ? losses[0]!.recover : "Puede deshacerlo con Ctrl+Z."].join(" ")
}

export const typeChange = (field: TemplateField, question: Question, type: QuestionType, fields: TemplateField[]): TypeChange => {
  const change = changeType(question, type)
  const kept = hasOptions(type) ? (change.options ?? []).map((option) => option.const) : []
  const dropped = question.options.map((option) => option.const).filter((option) => !kept.includes(option))
  const dependents = shownWith(fields, field, dropped).map(questionName)
  const losesRule = field.segun !== undefined && type.id !== "opciones"
  const losesText = field.texto_inicial !== undefined && type.id !== "parrafo"
  const losses = [
    losesOptions(question, type) && LOSSES.options,
    losesTable(question, type) && LOSSES.table,
    losesText && question.type.id === "parrafo" && !isBlank(field.texto_inicial!) && LOSSES.text,
    losesLimits(question, type) && LOSSES.limits,
    losesDecimals(question, type) && LOSSES.decimals,
    losesValidation(question, type) && LOSSES.validation,
  ].filter((loss): loss is Loss => Boolean(loss))
  return {
    content: withQuestion(field.content, question, change),
    cleared: { ...(losesRule ? { segun: undefined } : {}), ...(losesText ? { texto_inicial: undefined } : {}) },
    dropped,
    dependents,
    warning: warningOf(losses, losesRule && question.type.id === "opciones", dependents),
  }
}
