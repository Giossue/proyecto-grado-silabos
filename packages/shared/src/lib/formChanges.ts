import { formQuestions, type FormQuestion, type TemplateForm } from "../schemas/templateForm"
import type { TemplateAnswers } from "./templateAnswers"

/** Qué cambió en el formulario desde que se respondió, para que corregirlo no cueste respuestas. */
export type FormChanges = {
  /** Clave de hoy → la que tuvo esa pregunta antes de eliminarse y volverse a crear con el mismo nombre. */
  keys: Record<string, string>
  /** Clave de hoy → texto anterior de cada opción corregida → su texto de hoy. */
  options: Record<string, Record<string, string>>
  /** El nombre con que se conocía cada pregunta. */
  names: Record<string, string>
}

export const NO_FORM_CHANGES: FormChanges = { keys: {}, options: {}, names: {} }

/** Palabras que cambian el sentido: una opción que las gana o las pierde ya es otra. */
const MEANINGFUL = new Set(["no", "ni", "sin", "con", "y", "e", "o", "u"])
const CORRECTED_FROM = 0.8

const comparable = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()

const meaning = (text: string): string =>
  text
    .split(" ")
    .filter((word) => /\d/.test(word) || MEANINGFUL.has(word))
    .join(" ")

const distance = (left: string, right: string): number => {
  let row = Array.from({ length: right.length + 1 }, (_, index) => index)
  for (let i = 1; i <= left.length; i++) {
    const next = [i]
    for (let j = 1; j <= right.length; j++) next[j] = Math.min(next[j - 1]! + 1, row[j]! + 1, row[j - 1]! + (left[i - 1] === right[j - 1] ? 0 : 1))
    row = next
  }
  return row[right.length]!
}

/** Si el texto nuevo es el mismo, corregido o precisado: «Alpachca» → «Alpachaca», «Matriz» → «Matriz (Guaranda)». «Presencial» → «Semipresencial» no lo es. */
export const isCorrection = (before: string, now: string): boolean => {
  const [left, right] = [comparable(before), comparable(now)]
  if (left === "" || right === "") return before.trim() === now.trim()
  if (left === right) return true
  if (meaning(left) !== meaning(right)) return false
  const [short, long] = left.length < right.length ? [left, right] : [right, left]
  return ` ${long} `.includes(` ${short} `) || (left[0] === right[0] && 1 - distance(left, right) / long.length >= CORRECTED_FROM)
}

const optionsOf = (question: FormQuestion): string[] => (question.tipo === "desplegable" || question.tipo === "casillas" ? question.ajustes.opciones : [])

const correctedOptions = (before: string[], now: string[]): Record<string, string> => {
  const added = now.filter((option) => !before.includes(option))
  const found = before.filter((option) => !now.includes(option)).map((option) => [option, added.filter((candidate) => isCorrection(option, candidate))] as const)
  return Object.fromEntries(
    found.flatMap(([option, candidates]) => {
      const [only] = candidates
      const sure = candidates.length === 1 && found.every(([other, others]) => other === option || !others.includes(only!))
      return sure ? [[option, only!]] : []
    }),
  )
}

export const formChanges = (before: TemplateForm, now: TemplateForm): FormChanges => {
  const earlier = new Map(formQuestions(before).map(({ question }) => [question.clave, question]))
  const current = formQuestions(now).map(({ question }) => question)
  const claves = new Set(current.map((question) => question.clave))
  const removed = [...earlier.values()].filter((question) => !claves.has(question.clave))
  const keys: Record<string, string> = {}
  for (const question of current) {
    if (earlier.has(question.clave)) continue
    const at = removed.findIndex((candidate) => comparable(candidate.nombre) === comparable(question.nombre))
    if (at >= 0) keys[question.clave] = removed.splice(at, 1)[0]!.clave
  }
  const options: Record<string, Record<string, string>> = {}
  for (const question of current) {
    const source = earlier.get(keys[question.clave] ?? question.clave)
    const corrected = source ? correctedOptions(optionsOf(source), optionsOf(question)) : {}
    if (Object.keys(corrected).length > 0) options[question.clave] = corrected
  }
  return { keys, options, names: Object.fromEntries([...earlier.values()].map((question) => [question.clave, question.nombre])) }
}

const own = (record: Record<string, unknown>, key: string): boolean => Object.hasOwn(record, key)

const withCurrentText = (answer: unknown, texts: Record<string, string>): unknown => {
  if (Array.isArray(answer)) return answer.map((option) => withCurrentText(option, texts))
  return typeof answer === "string" && own(texts, answer) ? texts[answer] : answer
}

/** Las respuestas con las claves y los textos de opción del formulario de hoy; lo que no cambió pasa igual. */
export const carriedAnswers = (answers: TemplateAnswers, { keys, options }: FormChanges): TemplateAnswers => {
  const moved = Object.entries(keys).filter(([now, before]) => own(answers, before) && !own(answers, now))
  const left = new Set(moved.map(([, before]) => before))
  const carried: TemplateAnswers = Object.fromEntries(Object.entries(answers).filter(([clave]) => !left.has(clave)))
  for (const [now, before] of moved) carried[now] = answers[before]
  for (const [clave, texts] of Object.entries(options)) if (own(carried, clave)) carried[clave] = withCurrentText(carried[clave], texts)
  return carried
}
