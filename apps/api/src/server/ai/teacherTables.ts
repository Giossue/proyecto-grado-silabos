import { DATE_KIND, NUMBER_KIND, responseAttrs, responseLines, TIME_KIND, type ResponseAttrs } from "@silabos/shared/lib/responseKinds"
import { AUTO_NODE, autoText, cellName, checkText, isMark, numberedColumns, repeatOf, responseId, tableChecks, tableCopies, type TableCopy, type TableLine } from "@silabos/shared/lib/responseTable"
import { joinedCells } from "@silabos/shared/lib/tableJoins"
import { nodesOfType, RESPONSE_NODE, type DocumentNode } from "@silabos/shared/lib/templateDocument"

export type PlannedHours = Record<string, string>

const BLANK = "[sin llenar]"
const BLANKS: Record<string, string> = { [NUMBER_KIND]: "[número sin escribir]", [DATE_KIND]: "[fecha sin elegir]", [TIME_KIND]: "[hora sin escribir]" }
const CALCULATED = "[se calcula solo]"
const SAME_AS_ABOVE = "[unida con la de arriba]"

const inline = (text: string): string => text.replace(/\s+/gu, " ").trim()

function blankOf(response: DocumentNode, attrs: ResponseAttrs): string {
  if (isMark(response)) return "[sin marcar]"
  const options = attrs.options.map((option) => option.title).filter((title) => title !== "")
  return options.length > 0 ? `[sin elegir: ${options.join(" · ")}]` : (BLANKS[attrs.kind] ?? BLANK)
}

function answerText(table: DocumentNode, response: DocumentNode, line: TableLine): string {
  const id = responseId(response)
  const name = inline(cellName(table, id))
  const attrs = { ...responseAttrs(response), value: line.answers[id] ?? null }
  const written = responseLines(attrs).map(inline).filter(Boolean).join(" / ")
  const shown = written || (joinedCells(line).includes(id) ? SAME_AS_ABOVE : blankOf(response, attrs))
  return name === "" ? shown : `${name}: ${shown}`
}

function nodeTexts(node: DocumentNode, table: DocumentNode, copy: TableCopy, line: TableLine): string[] {
  if (node.type === "text") return [node.text ?? ""]
  if (node.type === RESPONSE_NODE) return [answerText(table, node, line)]
  if (node.type === AUTO_NODE) return [autoText(table, node, copy, line) || CALCULATED]
  return (node.content ?? []).flatMap((child) => nodeTexts(child, table, copy, line))
}

const asks = (row: DocumentNode): boolean => nodesOfType(row, RESPONSE_NODE).length + nodesOfType(row, AUTO_NODE).length > 0

function lineText(table: DocumentNode, copy: TableCopy, line: TableLine): string {
  const texts = (line.row.content ?? []).map((cell) => inline(nodeTexts(cell, table, copy, line).join(" "))).filter(Boolean)
  const cells = texts.filter((text, index) => !texts[index + 1]?.startsWith(`${text}: `))
  return cells.length === 0 ? "" : `${line.repeat === null ? "" : `Fila ${line.index + 1}: `}${cells.join(" | ")}`
}

const numbering = (column: string): string =>
  `La columna ${column === "" ? "del número" : `«${column}»`} se numera sola y no se escribe en ella: cada fila lleva un solo número, nunca varios, así que «1 a 4» son cuatro filas. «Enviar» no exige una cantidad de filas.`

function notesOf(table: DocumentNode, value: unknown, hours: PlannedHours): string[] {
  const repeats = (table.content ?? []).map(repeatOf).filter((repeat) => repeat !== null)
  const sums = tableChecks(table, value, hours).map(checkText)
  return [
    ...numberedColumns(table).map(numbering),
    ...(repeats.length > 0 ? ["El docente puede agregar más filas con «Agregar fila»."] : []),
    ...(repeats.some((repeat) => repeat.library === true) ? ["Puede llenar una fila con un libro del catálogo con «Buscar en la biblioteca física»."] : []),
    ...(repeatOf(table) === null ? [] : ["El docente puede agregar más tablas como esta con «Agregar tabla»."]),
    ...(sums.length > 0 ? [`Totales que se piden en la tabla: ${sums.join(" · ")}. Cada total suma las filas tal como están escritas, sin multiplicarlas, y «Enviar» rechaza el sílabo mientras alguno no se cumpla.`] : []),
  ]
}

export function teacherTableText(table: DocumentNode, value: unknown, hours: PlannedHours): string {
  const copies = tableCopies(table, value).map((copy) => {
    const lines = copy.lines.filter((line) => copy.index === 0 || asks(line.row)).map((line) => lineText(table, copy, line))
    return [...(repeatOf(table) === null ? [] : [`Tabla ${copy.index + 1}:`]), ...lines.filter(Boolean)].join("\n")
  })
  return [...copies, ...notesOf(table, value, hours)].join("\n")
}
