import type { DraftSections } from "@/components/domain/configuration/templateDraftState"
import { formFromSections } from "@/components/domain/configuration/templateFormJson"
import { shownInCard } from "@silabos/shared/lib/teacherFormation"
import { isSheetMark, MARK_TEXT, sheetMarks } from "@silabos/shared/lib/sheetMarks"
import { tableNotes, type SheetNotice, type TableNotes } from "@silabos/shared/lib/sheetNotices"
import { cellKinds, sheetTable, tableTraits, type SheetKind, type SheetTable, type TableTraits } from "@silabos/shared/lib/sheetTable"
import { systemRule } from "@silabos/shared/lib/systemRules"
import type { TemplateVariable } from "@silabos/shared/lib/templateDocument"
import { formQuestions } from "@silabos/shared/schemas/templateForm"

export type SheetImage = { origen: string; marca: string; ancho: number; alto: number }
export type WordField = { clave: string; nombre: string; seccion?: string; texto?: string; tabla?: SheetTable; aviso?: SheetNotice; leyenda?: SheetNotice; cierre?: SheetNotice; imagen?: SheetImage; tipo?: string; condicion?: string; tipos?: Record<string, SheetKind>; rasgos?: TableTraits }

const FACULTY_LOGO: WordField = { clave: "sistema:logo_facultad", nombre: "Logo de la facultad", imagen: { origen: "/plantilla/logo-facultad.png", marca: "logo_facultad", ancho: 5, alto: 1.5 } }

const LEGEND = ":aviso:filas:"

const noticesOf = (notes: TableNotes | undefined): Partial<WordField> => {
  if (notes === undefined) return {}
  const condition = notes.before.find(({ clave }) => !clave.includes(LEGEND))
  const legend = notes.before.find(({ clave }) => clave.includes(LEGEND))
  return {
    ...(condition ? { aviso: condition, condicion: condition.texto } : {}),
    ...(legend ? { leyenda: legend } : {}),
    ...(notes.after[0] ? { cierre: notes.after[0] } : {}),
  }
}

export const wordFields = (sections: DraftSections, system: TemplateVariable[]): WordField[] => {
  const form = formFromSections(sections)
  const notes = tableNotes(form, Object.fromEntries(system.map(({ key, label }) => [key, label])))
  return [
    ...formQuestions(form).filter(({ question }) => systemRule(question) === null).flatMap(({ section, question }): WordField[] => [
      {
        clave: `formulario:${question.clave}`,
        nombre: question.nombre,
        seccion: section.titulo,
        tipo: question.tipo,
        ...(question.tipo === "tabla" ? { tabla: sheetTable(question.clave, question.ajustes.cuadricula), tipos: cellKinds(question.clave, question.ajustes.cuadricula), rasgos: tableTraits(question.ajustes.cuadricula) } : {}),
        ...noticesOf(notes.get(question.clave)),
      },
      ...sheetMarks(question).map(({ clave, nombre }) => ({ clave: `formulario:${clave}`, nombre, seccion: section.titulo, texto: MARK_TEXT })),
    ]),
    ...[FACULTY_LOGO, ...system
      .filter((variable) => !shownInCard(variable))
      .map((variable): WordField => ({ clave: `sistema:${variable.key}`, nombre: variable.label, ...(isSheetMark("sistema", variable.key) ? { texto: MARK_TEXT } : {}) }))]
      .sort((left, right) => left.nombre.localeCompare(right.nombre, "es")),
  ]
}
