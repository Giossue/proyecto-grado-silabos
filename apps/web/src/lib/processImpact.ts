import type { TemplateDraftImpact } from "@/api/template"

export type PendingCounts = { to_draft: number; restarted: number; removed: number }
export type ImpactLine = { text: string; items?: string[] }

/** Más preguntas no se alcanzan a leer: el resto se resume con la cantidad. */
const QUESTIONS_SHOWN = 6

const syllabi = (count: number): string => (count === 1 ? "1 sílabo" : `${count} sílabos`)

const line = (count: number, one: string, many: string, items: string[] = []): ImpactLine | null =>
  count > 0 ? { text: `${syllabi(count)} ${count === 1 ? one : many}`, ...(items.length > 0 ? { items } : {}) } : null

const present = (lines: Array<ImpactLine | null>): ImpactLine[] => lines.filter((shown): shown is ImpactLine => shown !== null)

const questionLines = (questions: NonNullable<TemplateDraftImpact["questions"]>): string[] => {
  const rest = questions.length - QUESTIONS_SHOWN
  return [...questions.slice(0, QUESTIONS_SHOWN).map(({ name, syllabi: count }) => `«${name}», en ${syllabi(count)}`), ...(rest > 0 ? [rest === 1 ? "Y 1 pregunta más" : `Y ${rest} preguntas más`] : [])]
}

export const impactLines = ({ lose, back_to_draft, keep, questions = [] }: TemplateDraftImpact): ImpactLine[] =>
  present([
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
