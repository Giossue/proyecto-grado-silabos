import type { FormQuestion } from "../schemas/templateForm"
import { MARK_OPTION } from "./tableGrid"

export type SheetMark = { clave: string; nombre: string; opcion: string }

export const MARK_TEXT = MARK_OPTION.title

export const OPTION_SEPARATOR = "="

const SYSTEM_MARK = "marca_"

export const isSheetMark = (origen: string, clave: string): boolean => (origen === "sistema" ? clave.startsWith(SYSTEM_MARK) : clave.includes(OPTION_SEPARATOR))

export const sheetMarks = (question: FormQuestion): SheetMark[] =>
  question.tipo === "opciones" || question.tipo === "casillas" || question.tipo === "desplegable"
    ? question.ajustes.opciones.filter(Boolean).map((opcion) => ({ clave: `${question.clave}${OPTION_SEPARATOR}${opcion}`, nombre: `${question.nombre}: ${MARK_TEXT} en «${opcion}»`, opcion }))
    : []

export const marksOfAnswer = (question: FormQuestion, answer: unknown): string[] => {
  const chosen = Array.isArray(answer) ? answer : [answer]
  return sheetMarks(question).flatMap(({ clave, opcion }) => (chosen.includes(opcion) ? [clave] : []))
}
