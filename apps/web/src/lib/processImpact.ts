import type { TemplateDraftImpact } from "@/api/template"

export type PendingCounts = { to_draft: number; restarted: number; removed: number }

const syllabi = (count: number): string => (count === 1 ? "1 sílabo" : `${count} sílabos`)

const line = (count: number, one: string, many: string): string | null => (count > 0 ? `${syllabi(count)} ${count === 1 ? one : many}` : null)

const present = (lines: Array<string | null>): string[] => lines.filter((text): text is string => text !== null)

export const impactLines = ({ lose, back_to_draft, keep }: TemplateDraftImpact): string[] =>
  present([
    line(lose, "pierde respuestas que el formulario nuevo ya no acepta", "pierden respuestas que el formulario nuevo ya no acepta"),
    line(back_to_draft, "enviado o aprobado vuelve a borrador y conserva su historial", "enviados o aprobados vuelven a borrador y conservan su historial"),
    line(keep, "sigue igual", "siguen igual"),
  ])

export const pendingLines = ({ to_draft, restarted, removed }: PendingCounts): string[] =>
  present([
    line(to_draft, "vuelve a borrador y conserva su contenido", "vuelven a borrador y conservan su contenido"),
    line(restarted, "empieza de cero porque cambió su docente", "empiezan de cero porque cambió su docente"),
    line(removed, "sin iniciar se elimina porque su materia ya no genera sílabo", "sin iniciar se eliminan porque su materia ya no genera sílabo"),
  ])
