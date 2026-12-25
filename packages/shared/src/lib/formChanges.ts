import { trimEnds } from "./trimEnds"
import { formQuestions, type FormQuestion, type TemplateForm } from "../schemas/templateForm"
import type { TemplateAnswers } from "./templateAnswers"

/** Una opción cuyo texto parece una errata corregida: cambia respuestas, así que se confirma antes. */
export type CorrectedOption = { clave: string; before: string; now: string }

/** Qué cambió en el formulario desde que se respondió, para que corregirlo no cueste respuestas. */
export type FormChanges = {
  /** Clave de hoy → la que tuvo esa pregunta antes de eliminarse y volverse a crear en su misma sección. */
  keys: Record<string, string>
  /** Clave de hoy → texto anterior de cada opción → su texto de hoy. */
  options: Record<string, Record<string, string>>
  corrected: CorrectedOption[]
  /** El nombre con que se conocía cada pregunta. */
  names: Record<string, string>
}

export const NO_FORM_CHANGES: FormChanges = { keys: {}, options: {}, corrected: [], names: {} }

const TYPO_WORD_LENGTH = 5

const withoutAccents = (text: string): string => text.normalize("NFD").replace(/[\u0300\u0301\u0308]/gu, "").normalize("NFC").toLowerCase()

/** Solo se quitan signos que no dicen nada en los bordes de cada palabra: «> 50» y «< 50», «A+» y «A-» o «1.5» y «15» siguen siendo distintos. */
const LOOSE_SIGNS = ".,;:¡!¿?\"'«»“”‘’()[]"

const wordsOf = (text: string): string[] =>
  withoutAccents(text)
    .split(/\s+/u)
    .map((word) => trimEnds(word, LOOSE_SIGNS))
    .filter(Boolean)

const sameWords = (left: string, right: string): boolean => {
  const [before, now] = [wordsOf(left), wordsOf(right)]
  return before.length > 0 && now.length > 0 ? before.join(" ") === now.join(" ") : left.trim() === right.trim()
}

const oneLetterApart = (left: string, right: string): boolean => {
  const [short, long] = left.length <= right.length ? [left, right] : [right, left]
  let start = 0
  while (start < short.length && short[start] === long[start]) start++
  let end = 0
  while (end < short.length - start && short[short.length - 1 - end] === long[long.length - 1 - end]) end++
  const [mine, theirs] = [short.slice(start, short.length - end), long.slice(start, long.length - end)]
  return (mine.length <= 1 && theirs.length === 1) || (mine.length === 2 && theirs.length === 2 && mine[0] === theirs[1] && mine[1] === theirs[0])
}

/** Una errata: las mismas palabras y una sola letra distinta en una de ellas, que no sea la primera («legal» e «ilegal»). Con más diferencia ya puede ser otra opción («inductivo» y «deductivo»). */
export const isTypo = (before: string, now: string): boolean => {
  const [left, right] = [wordsOf(before), wordsOf(now)]
  if (left.length !== right.length) return false
  const changed = left.flatMap((word, index) => (word === right[index] ? [] : [[word, right[index]!] as const]))
  const [only] = changed
  return changed.length === 1 && only!.every((word) => word.length >= TYPO_WORD_LENGTH && /^\p{L}+$/u.test(word)) && only![0][0] === only![1][0] && oneLetterApart(...only!)
}

const optionsOf = (question: FormQuestion): string[] => (question.tipo === "desplegable" || question.tipo === "casillas" ? question.ajustes.opciones : [])

/** Cada opción que ya no está, con la nueva que le corresponde si solo hay una candidata y no la comparte con otra. */
const paired = (before: string[], now: string[], alike: (before: string, now: string) => boolean): [string, string][] => {
  const found = before.map((option) => [option, now.filter((candidate) => alike(option, candidate))] as const)
  return found.flatMap(([option, candidates]) => {
    const [only] = candidates
    return candidates.length === 1 && found.every(([other, others]) => other === option || !others.includes(only!)) ? [[option, only!]] : []
  })
}

const optionChanges = (before: string[], now: string[]): { same: [string, string][]; typos: [string, string][] } => {
  const [gone, added] = [before.filter((option) => !now.includes(option)), now.filter((option) => !before.includes(option))]
  const same = paired(gone, added, sameWords)
  const [left, right] = [new Set(same.map(([option]) => option)), new Set(same.map(([, option]) => option))]
  return { same, typos: paired(gone.filter((option) => !left.has(option)), added.filter((option) => !right.has(option)), isTypo) }
}

type Placed = ReturnType<typeof formQuestions>[number]

const samePlace = (left: Placed, right: Placed): boolean =>
  (left.section.clave === right.section.clave || sameWords(left.section.titulo, right.section.titulo)) && sameWords(left.question.nombre, right.question.nombre)

const recreated = (before: Placed[], now: Placed[]): Record<string, string> => {
  const [earlier, current] = [new Set(before.map(({ question }) => question.clave)), new Set(now.map(({ question }) => question.clave))]
  const [gone, added] = [before.filter(({ question }) => !current.has(question.clave)), now.filter(({ question }) => !earlier.has(question.clave))]
  return Object.fromEntries(
    added.flatMap((item) => {
      const candidates = gone.filter((candidate) => samePlace(candidate, item))
      const alone = candidates.length === 1 && added.filter((other) => samePlace(other, item)).length === 1
      return alone ? [[item.question.clave, candidates[0]!.question.clave]] : []
    }),
  )
}

export const formChanges = (before: TemplateForm, now: TemplateForm): FormChanges => {
  const [earlier, current] = [formQuestions(before), formQuestions(now)]
  const known = new Map(earlier.map(({ question }) => [question.clave, question]))
  const keys = recreated(earlier, current)
  const options: Record<string, Record<string, string>> = {}
  const corrected: CorrectedOption[] = []
  for (const { question } of current) {
    const source = known.get(keys[question.clave] ?? question.clave)
    if (!source) continue
    const { same, typos } = optionChanges(optionsOf(source), optionsOf(question))
    if (same.length + typos.length > 0) options[question.clave] = Object.fromEntries([...same, ...typos])
    corrected.push(...typos.map(([text, next]) => ({ clave: question.clave, before: text, now: next })))
  }
  return { keys, options, corrected, names: Object.fromEntries([...known.values()].map((question) => [question.clave, question.nombre])) }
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

/** Las erratas corregidas que tocan esas respuestas. */
export const correctedIn = (answers: TemplateAnswers, { keys, corrected }: FormChanges): CorrectedOption[] =>
  corrected.filter(({ clave, before }) => {
    const earlier = keys[clave]
    const answer = own(answers, clave) ? answers[clave] : earlier !== undefined && own(answers, earlier) ? answers[earlier] : undefined
    return Array.isArray(answer) ? answer.includes(before) : answer === before
  })
