import type { FormQuestion } from "../schemas/templateForm"
import { tableResponses } from "./responseTable"

/** A table nobody fills in (no cell of the teacher): the institution's text, printed as it is. */
export const isFixedTable = (question: FormQuestion): boolean => question.tipo === "tabla" && tableResponses(question.ajustes.cuadricula).length === 0
