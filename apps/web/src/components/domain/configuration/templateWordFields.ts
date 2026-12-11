import type { DraftSections } from "@/components/domain/configuration/templateDraftState"
import { formFromSections } from "@/components/domain/configuration/templateFormJson"
import { shownInCard } from "@silabos/shared/lib/teacherFormation"
import { isSheetMark, MARK_TEXT, sheetMarks } from "@silabos/shared/lib/sheetMarks"
import { tableNotices, type SheetNotice } from "@silabos/shared/lib/sheetNotices"
import { sheetTable, type SheetTable } from "@silabos/shared/lib/sheetTable"
import { systemRule } from "@silabos/shared/lib/systemRules"
import type { TemplateVariable } from "@silabos/shared/lib/templateDocument"
import { formQuestions } from "@silabos/shared/schemas/templateForm"

export type SheetImage = { origen: string; marca: string; ancho: number; alto: number }
export type WordField = { clave: string; nombre: string; seccion?: string; texto?: string; tabla?: SheetTable; aviso?: SheetNotice; imagen?: SheetImage }

const FACULTY_LOGO: WordField = { clave: "sistema:logo_facultad", nombre: "Logo de la facultad", imagen: { origen: "/plantilla/logo-facultad.png", marca: "logo_facultad", ancho: 5, alto: 1.5 } }

export const wordFields = (sections: DraftSections, system: TemplateVariable[]): WordField[] => {
  const form = formFromSections(sections, () => false)
  const notices = tableNotices(form, Object.fromEntries(system.map(({ key, label }) => [key, label])))
  return [
    ...formQuestions(form).filter(({ question }) => systemRule(question) === null).flatMap(({ section, question }): WordField[] => [
      {
        clave: `formulario:${question.clave}`,
        nombre: question.nombre,
        seccion: section.titulo,
        ...(question.tipo === "tabla" ? { tabla: sheetTable(question.clave, question.ajustes.cuadricula) } : {}),
        ...(notices.has(question.clave) ? { aviso: notices.get(question.clave) } : {}),
      },
      ...sheetMarks(question).map(({ clave, nombre }) => ({ clave: `formulario:${clave}`, nombre, seccion: section.titulo, texto: MARK_TEXT })),
    ]),
    ...[FACULTY_LOGO, ...system
      .filter((variable) => !shownInCard(variable))
      .map((variable): WordField => ({ clave: `sistema:${variable.key}`, nombre: variable.label, ...(isSheetMark("sistema", variable.key) ? { texto: MARK_TEXT } : {}) }))]
      .sort((left, right) => left.nombre.localeCompare(right.nombre, "es")),
  ]
}
