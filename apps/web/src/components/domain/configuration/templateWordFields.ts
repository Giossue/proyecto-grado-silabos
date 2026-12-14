import type { DraftSections } from "@/components/domain/configuration/templateDraftState"
import { formFromSections } from "@/components/domain/configuration/templateFormJson"
import { shownInCard } from "@silabos/shared/lib/teacherFormation"
import { isSheetMark, MARK_TEXT, sheetMarks } from "@silabos/shared/lib/sheetMarks"
import { tableNotices, type SheetNotice } from "@silabos/shared/lib/sheetNotices"
import { cellKinds, sheetTable, tableTraits, type SheetKind, type SheetTable, type TableTraits } from "@silabos/shared/lib/sheetTable"
import { systemRule } from "@silabos/shared/lib/systemRules"
import type { TemplateVariable } from "@silabos/shared/lib/templateDocument"
import { formQuestions } from "@silabos/shared/schemas/templateForm"

export type SheetImage = { origen: string; marca: string; ancho: number; alto: number }
export type WordField = { clave: string; nombre: string; seccion?: string; texto?: string; tabla?: SheetTable; aviso?: SheetNotice; imagen?: SheetImage; tipo?: string; condicion?: string; tipos?: Record<string, SheetKind>; rasgos?: TableTraits }

const FACULTY_LOGO: WordField = { clave: "sistema:logo_facultad", nombre: "Logo de la facultad", imagen: { origen: "/plantilla/logo-facultad.png", marca: "logo_facultad", ancho: 5, alto: 1.5 } }

export const wordFields = (sections: DraftSections, system: TemplateVariable[]): WordField[] => {
  const form = formFromSections(sections)
  const notices = tableNotices(form, Object.fromEntries(system.map(({ key, label }) => [key, label])))
  return [
    ...formQuestions(form).filter(({ question }) => systemRule(question) === null).flatMap(({ section, question }): WordField[] => [
      {
        clave: `formulario:${question.clave}`,
        nombre: question.nombre,
        seccion: section.titulo,
        tipo: question.tipo,
        ...(question.tipo === "tabla" ? { tabla: sheetTable(question.clave, question.ajustes.cuadricula), tipos: cellKinds(question.clave, question.ajustes.cuadricula), rasgos: tableTraits(question.ajustes.cuadricula) } : {}),
        ...(notices.has(question.clave) ? { aviso: notices.get(question.clave), condicion: notices.get(question.clave)!.texto } : {}),
      },
      ...sheetMarks(question).map(({ clave, nombre }) => ({ clave: `formulario:${clave}`, nombre, seccion: section.titulo, texto: MARK_TEXT })),
    ]),
    ...[FACULTY_LOGO, ...system
      .filter((variable) => !shownInCard(variable))
      .map((variable): WordField => ({ clave: `sistema:${variable.key}`, nombre: variable.label, ...(isSheetMark("sistema", variable.key) ? { texto: MARK_TEXT } : {}) }))]
      .sort((left, right) => left.nombre.localeCompare(right.nombre, "es")),
  ]
}
