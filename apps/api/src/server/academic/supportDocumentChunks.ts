export const CHUNK_CHARACTERS = 1500
export const MAX_CHUNKS = 5000

const LABEL_CHARACTERS = 110
const MARGIN_CHARACTERS = 120
const ARTICLE_LEVEL = 7
const CLAUSE_LEVEL = 8
const PATH_SEPARATOR = " › "

export type TextChunk = { page: number; position: number; section: string; text: string }

type Cell = { text: string; spans: string; width: number }
type Row = Cell[]
type Block = { kind: "heading"; level: number; text: string } | { kind: "text"; text: string; label: Label | null } | { kind: "table"; header: Row[]; rows: Row[] }
type Label = { level: number; text: string }

const PRIVATE_BULLETS = /[-]/gu
const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f]/gu
const CHAPTER = /^(t[ií]tulo|cap[ií]tulo|secci[oó]n)\s+[\divxlc]+/iu
const ARTICLE = /^art(?:\.|[ií]culo)\s*\d+[\s.\-–]*[^.]{0,90}/iu
const CLAUSE = /^\s*\*\*\s*([a-z]\)[^*]{2,90})\*\*/iu

const lengthOf = (text: string): number => [...text].length

const inline = (text: string): string =>
  text
    .replace(/!\[[^\]]*\]\([^)]*\)/gu, " ")
    .replace(/<\/?u>/giu, "")
    .replace(/\*\*|__/gu, "")
    .replace(PRIVATE_BULLETS, "•")
    .replace(CONTROL, " ")
    .replace(/[ \t ]+/gu, " ")
    .trim()

const label = (text: string): string => [...text.replace(/[\s.\-–]+$/u, "")].slice(0, LABEL_CHARACTERS).join("").trim()

export const plainText = (text: string): string =>
  text
    .replace(/<\/t[dh]>/giu, " ")
    .replace(/<\/tr>/giu, "\n")
    .replace(/<\/?(?:table|tr|td|th)(?:\s[^>]*)?>/giu, "")
    .replace(/[ \t]+/gu, " ")
    .replace(/ *\n\s*/gu, "\n")
    .trim()

const widthOf = (row: Row): number => row.reduce((sum, cell) => sum + cell.width, 0)
const isFilled = (row: Row): boolean => row.some((cell) => cell.text !== "")
const plainRow = (row: Row): string => row.map((cell) => cell.text).filter((text) => text !== "").join(" ")

function rowHtml(row: Row, tag: "td" | "th"): string {
  return `<tr>${row.map((cell) => `<${tag}${cell.spans}>${cell.text}</${tag}>`).join("")}</tr>`
}

function markdownRow(line: string): Row {
  return line
    .trim()
    .replace(/^\||\|$/gu, "")
    .split(/(?<!\\)\|/u)
    .map((cell) => ({ text: inline(cell.replace(/\\\|/gu, "|").replace(/<br\s*\/?>/giu, " ")), spans: "", width: 1 }))
}

function markdownTable(lines: string[]): Block {
  const separator = lines[1] !== undefined && /^\|[\s:|-]+\|?$/u.test(lines[1].trim())
  const rows = lines.filter((_, index) => !(separator && index === 1)).map(markdownRow)
  const headed = separator && rows[0].filter((cell) => cell.text !== "").length * 2 >= rows[0].length
  return { kind: "table", header: headed ? [rows[0]] : [], rows: (headed ? rows.slice(1) : rows).filter(isFilled) }
}

function htmlTable(html: string): Block {
  const header: Row[] = []
  const rows: Row[] = []
  for (const [, content] of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/giu)) {
    const cells = [...content.matchAll(/<(t[dh])([^>]*)>([\s\S]*?)<\/\1>/giu)]
    const row = cells.map(([, , attributes, text]) => {
      const spans = [...attributes.matchAll(/\b(colspan|rowspan)="?(\d+)"?/giu)]
      const width = Number(spans.find(([, name]) => name.toLowerCase() === "colspan")?.[2] ?? 1)
      return { text: inline(text.replace(/<br\s*\/?>/giu, " ").replace(/\s+/gu, " ")), spans: spans.map(([, name, value]) => ` ${name.toLowerCase()}="${value}"`).join(""), width }
    })
    if (!isFilled(row)) continue
    if (rows.length === 0 && cells.every(([, tag]) => tag.toLowerCase() === "th")) header.push(row)
    else rows.push(row)
  }
  return { kind: "table", header, rows }
}

function blocksOf(page: string): Block[] {
  const blocks: Block[] = []
  let paragraph: string[] = []
  const close = (): void => {
    const raw = paragraph.join("\n")
    const text = paragraph.map(inline).filter((line) => line !== "").join("\n")
    paragraph = []
    if (text === "") return
    const article = ARTICLE.exec(text)
    const clause = CLAUSE.exec(raw)
    const found = article ? { level: ARTICLE_LEVEL, text: label(article[0]) } : clause ? { level: CLAUSE_LEVEL, text: label(inline(clause[1])) } : null
    blocks.push({ kind: "text", text, label: found })
  }
  const lines = page.replace(/\r\n?/gu, "\n").split("\n")
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]
    if (/^\s*<table/iu.test(line)) {
      close()
      const html = [line]
      while (!/<\/table>/iu.test(html[html.length - 1]) && index + 1 < lines.length) html.push(lines[++index])
      blocks.push(htmlTable(html.join("\n")))
      continue
    }
    if (/^\s*\|/u.test(line)) {
      close()
      const table = [line]
      while (/^\s*\|/u.test(lines[index + 1] ?? "")) table.push(lines[++index])
      blocks.push(markdownTable(table))
      continue
    }
    const heading = /^(#{1,6})\s+(.+)$/u.exec(line)
    if (heading) {
      close()
      const text = inline(heading[2])
      if (text !== "") blocks.push({ kind: "heading", level: ARTICLE.test(text) ? ARTICLE_LEVEL : heading[1].length, text })
      continue
    }
    if (line.trim() === "") close()
    else if (/^\s*```/u.test(line)) continue
    else {
      if (CLAUSE.test(line) || ARTICLE.test(inline(line))) close()
      paragraph.push(line)
    }
  }
  close()
  return blocks
}

function looksLikeHeader(row: Row): boolean {
  return row.every((cell) => cell.text !== "" && !/\d/u.test(cell.text.replace(/\bnivel \d+/giu, "")))
}

type Table = Extract<Block, { kind: "table" }>

function trailingTable(blocks: Block[]): Table | null {
  let rest = 0
  for (const block of [...blocks].reverse()) {
    if (block.kind === "table") return block
    rest += lengthOf(block.text)
    if (rest > MARGIN_CHARACTERS) return null
  }
  return null
}

function continueTable(blocks: Block[], previous: Table | null): void {
  if (previous === null || previous.header.length === 0) return
  let before = 0
  for (const block of blocks) {
    if (block.kind === "table") {
      const own = block.header[0]
      if (own !== undefined && looksLikeHeader(own)) return
      const first = own ?? block.rows[0]
      if (first === undefined || widthOf(first) !== widthOf(previous.header[0])) return
      block.rows = [...block.header, ...block.rows]
      block.header = previous.header
      return
    }
    before += lengthOf(block.text)
    if (before > MARGIN_CHARACTERS) return
  }
}

function pieces(text: string): string[] {
  if (lengthOf(text) <= CHUNK_CHARACTERS) return [text]
  const out: string[] = []
  let current = ""
  const push = (): void => {
    if (current.trim() !== "") out.push(current.trim())
    current = ""
  }
  for (const sentence of text.match(/[^.!?;:\n]+[.!?;:\n]*\s*/gu) ?? [text]) {
    const characters = [...sentence]
    for (let start = 0; start < characters.length; start += CHUNK_CHARACTERS) {
      const part = characters.slice(start, start + CHUNK_CHARACTERS).join("")
      if (current !== "" && lengthOf(current) + lengthOf(part) > CHUNK_CHARACTERS) push()
      current += part
    }
  }
  push()
  return out
}

class Sections {
  private path: Label[] = []
  private chapter: Label | null = null

  open(level: number, text: string): void {
    if (level === ARTICLE_LEVEL && this.chapter !== null) this.path = [this.chapter]
    else this.path = this.path.filter((entry) => entry.level < level)
    const entry = { level, text: label(text) }
    if (CHAPTER.test(entry.text)) this.chapter = entry
    this.path.push(entry)
  }

  toString(): string {
    return this.path.map((entry) => entry.text).join(PATH_SEPARATOR)
  }
}

export function chunksOf(pages: string[]): TextChunk[] {
  const chunks: TextChunk[] = []
  const sections = new Sections()
  let previous: Table | null = null
  let page = 1
  let parts: string[] = []
  let size = 0
  let hasBody = false
  let section = ""

  const flush = (): void => {
    const text = parts.join("\n\n")
    if (/\p{L}|\d/u.test(text)) chunks.push({ page, position: chunks.length + 1, section, text })
    parts = []
    size = 0
    hasBody = false
  }
  const add = (text: string, characters: number, body: boolean): void => {
    if (hasBody && size + characters > CHUNK_CHARACTERS) flush()
    if (parts.length === 0 || body) section = sections.toString()
    parts.push(text)
    size += characters
    hasBody ||= body
  }

  for (const [index, markdown] of pages.entries()) {
    if (hasBody) flush()
    page = index + 1
    const blocks = blocksOf(markdown)
    continueTable(blocks, previous)
    for (const block of blocks) {
      if (block.kind === "heading") {
        if (hasBody) flush()
        sections.open(block.level, block.text)
        add(block.text, lengthOf(block.text), lengthOf(block.text) > LABEL_CHARACTERS * 2)
        continue
      }
      if (block.kind === "text") {
        if (block.label !== null) {
          if (hasBody) flush()
          sections.open(block.label.level, block.label.text)
        }
        for (const piece of pieces(block.text)) add(piece, lengthOf(piece), true)
        continue
      }
      const header = block.header.map((row) => rowHtml(row, "th")).join("\n")
      const headerSize = block.header.reduce((sum, row) => sum + lengthOf(plainRow(row)), 0)
      let rows: string[] = []
      let rowsSize = headerSize
      const close = (): void => {
        if (rows.length === 0) return
        add(`<table>${[header, ...rows].filter((part) => part !== "").join("\n")}</table>`, rowsSize, true)
        rows = []
        rowsSize = headerSize
      }
      for (const row of block.rows) {
        const characters = lengthOf(plainRow(row))
        if (rows.length > 0 && rowsSize + characters > CHUNK_CHARACTERS) close()
        rows.push(rowHtml(row, "td"))
        rowsSize += characters
      }
      close()
    }
    const last = trailingTable(blocks)
    previous = last ?? (blocks.length === 0 ? previous : null)
  }
  if (parts.length > 0) flush()
  return chunks.slice(0, MAX_CHUNKS)
}
