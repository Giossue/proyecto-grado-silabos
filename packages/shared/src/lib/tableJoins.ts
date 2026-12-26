import { responseId, tableResponses } from "./tableGrid"
import type { DocumentNode } from "./templateDocument"

export const JOINED = "+unidas"

type Answers = Record<string, unknown>
type Line = { row: DocumentNode; repeat: unknown; index: number; answers: Answers }

const isBlank = (value: unknown): boolean => value === undefined || value === null || value === ""

const idsOf = (answers: Answers): string[] => {
  const held = answers[JOINED]
  return Array.isArray(held) ? held.filter((id) => typeof id === "string") : []
}

const withIds = (answers: Answers, ids: string[]): Answers => {
  const { [JOINED]: _ids, ...others } = answers
  void _ids
  return ids.length > 0 ? { ...others, [JOINED]: ids } : others
}

const isJoined = (rows: Answers[], index: number, id: string): boolean => index > 0 && index < rows.length && idsOf(rows[index]!).includes(id) && isBlank(rows[index]![id])

export const joinId = (cell: DocumentNode): string => {
  const [only, ...others] = tableResponses(cell)
  return only?.attrs?.joinable === true && others.length === 0 ? responseId(only) : ""
}

const joinIds = (row: DocumentNode): string[] => (row.content ?? []).map(joinId).filter(Boolean)

export const joinedCells = ({ row, repeat, index, answers }: Line): string[] =>
  repeat && index > 0 ? idsOf(answers).filter((id) => isBlank(answers[id]) && joinIds(row).includes(id)) : []

export const joinedBelow = (lines: Line[], index: number, id: string): number => {
  const below = lines.slice(index + 1)
  const end = below.findIndex((line) => !joinedCells(line).includes(id))
  return end < 0 ? below.length : end
}

export const joinHead = <L extends Line>(lines: L[], line: L, id: string): L => {
  let at = lines.indexOf(line)
  while (joinedCells(lines[at]!).includes(id)) at--
  return lines[at]!
}

const keepIn = (allowed: string[], ids: string[]): string[] => [...new Set(ids)].filter((id) => allowed.includes(id))

export const keptJoins = (row: DocumentNode, answers: Answers): Answers => {
  const ids = idsOf(answers)
  return ids.length > 0 ? withIds({}, keepIn(joinIds(row), ids)) : {}
}

const headOf = (rows: Answers[], index: number, id: string): number => {
  let head = index - 1
  while (isJoined(rows, head, id)) head--
  return head
}

export const joinedText = (rows: Answers[], index: number, response: DocumentNode): string => {
  const id = responseId(response)
  return [rows[headOf(rows, index, id)]?.[id], rows[index]?.[id]].filter((text) => !isBlank(text)).join(response.attrs?.singleLine === true ? " " : "\n")
}

export const rowJoined = (rows: Answers[], index: number, response: DocumentNode): Answers[] => {
  const id = responseId(response)
  const head = headOf(rows, index, id)
  const text = joinedText(rows, index, response)
  return rows.map((row, position) => {
    if (position === head) return text ? { ...row, [id]: text } : row
    if (position !== index) return row
    const { [id]: _own, ...others } = row
    void _own
    return withIds(others, [...idsOf(row).filter((held) => held !== id), id])
  })
}

export const rowSeparated = (rows: Answers[], head: number, response: DocumentNode): Answers[] => {
  const id = responseId(response)
  let end = head + 1
  while (isJoined(rows, end, id)) end++
  return rows.map((row, position) => (position > head && position < end ? withIds(row, idsOf(row).filter((held) => held !== id)) : row))
}

export const withoutRow = (rows: Answers[], index: number): Answers[] =>
  rows.flatMap((row, position) => {
    if (position === index) return []
    const freed = position === index + 1 ? idsOf(row).filter((id) => isJoined(rows, position, id) && !isJoined(rows, index, id)) : []
    if (freed.length === 0) return [row]
    const taken = Object.fromEntries(freed.filter((id) => !isBlank(rows[index]![id])).map((id) => [id, rows[index]![id]]))
    return [withIds({ ...row, ...taken }, idsOf(row).filter((id) => !freed.includes(id)))]
  })
