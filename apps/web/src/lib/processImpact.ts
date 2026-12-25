import type { TemplateDraftImpact } from "@/api/template"

export type PendingCounts = { to_draft: number; restarted: number; removed: number }
export type ImpactLine = { text: string; items?: string[] }

/** Más no se alcanzan a leer: el resto se resume con la cantidad. */
const ITEMS_SHOWN = 6

const syllabi = (count: number): string => (count === 1 ? "1 sílabo" : `${count} sílabos`)

const line = (count: number, one: string, many: string, items: string[] = []): ImpactLine | null =>
  count > 0 ? { text: `${syllabi(count)} ${count === 1 ? one : many}`, ...(items.length > 0 ? { items } : {}) } : null

const present = (lines: Array<ImpactLine | null>): ImpactLine[] => lines.filter((shown): shown is ImpactLine => shown !== null)

const firstOnes = (items: string[], one: string, many: string): string[] => {
  const rest = items.length - ITEMS_SHOWN
  return [...items.slice(0, ITEMS_SHOWN), ...(rest > 0 ? [`Y ${rest} ${rest === 1 ? one : many} más`] : [])]
}

const questionLines = (questions: NonNullable<TemplateDraftImpact["questions"]>): string[] =>
  firstOnes(questions.map(({ name, syllabi: count }) => `«${name}», en ${syllabi(count)}`), "pregunta", "preguntas")

const optionLines = (options: NonNullable<TemplateDraftImpact["options"]>): string[] =>
  firstOnes(options.map(({ before, now, syllabi: count }) => `«${before}» pasa a «${now}», en ${syllabi(count)}`), "opción", "opciones")

export const impactLines = ({ lose, back_to_draft, keep, questions = [], options = [] }: TemplateDraftImpact): ImpactLine[] =>
  present([
    options.length > 0 ? { text: "La opción que eligió el docente toma el texto corregido", items: optionLines(options) } : null,
    line(lose, "pierde respuestas que el formulario nuevo ya no acepta; quedan en «Versiones anteriores»", "pierden respuestas que el formulario nuevo ya no acepta; quedan en «Versiones anteriores»", questionLines(questions)),
    line(back_to_draft, "enviado o aprobado vuelve a borrador y conserva su historial", "enviados o aprobados vuelven a borrador y conservan su historial"),
    line(keep, "sigue igual", "siguen igual"),
  ])

export const pendingLines = ({ to_draft, restarted, removed }: PendingCounts): ImpactLine[] =>
  present([
    line(to_draft, "vuelve a borrador y conserva su contenido", "vuelven a borrador y conservan su contenido"),
    line(restarted, "empieza de cero porque cambió su docente; el anterior conserva lo que escribió", "empiezan de cero porque cambió su docente; los anteriores conservan lo que escribieron"),
    line(removed, "sin iniciar se elimina porque su materia ya no genera sílabo", "sin iniciar se eliminan porque su materia ya no genera sílabo"),
  ])
