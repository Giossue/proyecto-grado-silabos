import type { TemplateDraftImpact } from "@/api/template"

export type PendingCounts = { to_draft: number; restarted: number; to_coordination: number }

const syllabi = (count: number): string => (count === 1 ? "1 sílabo" : `${count} sílabos`)

const line = (count: number, one: string, many: string): string | null => (count > 0 ? `${syllabi(count)} ${count === 1 ? one : many}` : null)

const present = (lines: Array<string | null>): string[] => lines.filter((text): text is string => text !== null)

export const impactLines = ({ lose, back_to_draft, keep }: TemplateDraftImpact): string[] =>
  present([
    line(lose, "pierde respuestas que el formulario nuevo ya no acepta", "pierden respuestas que el formulario nuevo ya no acepta"),
    line(back_to_draft, "enviado o aprobado vuelve a borrador y conserva su historial", "enviados o aprobados vuelven a borrador y conservan su historial"),
    line(keep, "sigue igual", "siguen igual"),
  ])

export const pendingLines = ({ to_draft, to_coordination, restarted }: PendingCounts): string[] =>
  present([
    line(to_draft, "vuelve a borrador", "vuelven a borrador"),
    line(to_coordination, "vuelve a Coordinación", "vuelven a Coordinación"),
    line(restarted, "pierde su contenido y empieza de nuevo", "pierden su contenido y empiezan de nuevo"),
  ])
