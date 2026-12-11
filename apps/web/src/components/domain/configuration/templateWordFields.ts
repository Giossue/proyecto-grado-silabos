import type { DraftSections } from "@/components/domain/configuration/templateDraftState"
import { formFromSections } from "@/components/domain/configuration/templateFormJson"
import { shownInCard } from "@silabos/shared/lib/teacherFormation"
import { MARK_TEXT, sheetMarks } from "@silabos/shared/lib/sheetMarks"
import { sheetTable, type SheetTable } from "@silabos/shared/lib/sheetTable"
import type { TemplateVariable } from "@silabos/shared/lib/templateDocument"
import { formQuestions } from "@silabos/shared/schemas/templateForm"

export type WordField = { clave: string; nombre: string; texto?: string; tabla?: SheetTable }

const SYSTEM_MARK = "marca_"

export const wordFields = (sections: DraftSections, system: TemplateVariable[]): WordField[] => [
  ...formQuestions(formFromSections(sections, () => false)).flatMap(({ question }): WordField[] => [
    {
      clave: `formulario:${question.clave}`,
      nombre: question.nombre,
      ...(question.tipo === "tabla" ? { tabla: sheetTable(question.clave, question.ajustes.cuadricula) } : {}),
    },
    ...sheetMarks(question).map(({ clave, nombre }) => ({ clave: `formulario:${clave}`, nombre, texto: MARK_TEXT })),
  ]),
  ...system
    .filter((variable) => !shownInCard(variable))
    .map((variable): WordField => ({ clave: `sistema:${variable.key}`, nombre: variable.label, ...(variable.key.startsWith(SYSTEM_MARK) ? { texto: MARK_TEXT } : {}) }))
    .sort((left, right) => left.nombre.localeCompare(right.nombre, "es")),
]
