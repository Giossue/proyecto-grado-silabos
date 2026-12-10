import type { DraftSections } from "@/components/domain/configuration/templateDraftState"
import { formFromSections } from "@/components/domain/configuration/templateFormJson"
import type { TemplateVariable } from "@silabos/shared/lib/templateDocument"
import { formQuestions } from "@silabos/shared/schemas/templateForm"

export type WordField = { clave: string; nombre: string }

export const wordFields = (sections: DraftSections, system: TemplateVariable[]): WordField[] => [
  ...formQuestions(formFromSections(sections, () => false)).map(({ question }) => ({ clave: `formulario:${question.clave}`, nombre: question.nombre })),
  ...system.map((variable) => ({ clave: `sistema:${variable.key}`, nombre: variable.label })),
]
