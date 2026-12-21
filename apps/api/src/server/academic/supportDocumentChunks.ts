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
type Block = { kind: "heading"; level: number; text: string; label: Label | null } | { kind: "text"; text: string; label: Label | null } | { kind: "table"; header: Row[]; rows: Row[] }
type Label = { level: number; text: string; article?: number }

type Table = Extract<Block, { kind: "table" }>

const PRIVATE_BULLETS = /[\uf000-\uf0ff]/gu
const CONTROL = /[\u0000-\u0008\u000b-\u001f\u007f]/gu
const CHAPTER = /^(t[ií]tulo|cap[ií]tulo|secci[oó]n)\s+[\divxlc]+/iu
const CHAPTER_RANKS: Record<string, number> = { t: 1, c: 2, s: 3 }
const ARTICLE = /^(?:Art|ART)(?:\.|[ií]culo|[IÍ]CULO)\s*(\d+)\s*[.\-–:][\s.\-–:]*[^.]{0,90}/u
const BOLD_ARTICLE = /^\s*\*\*\s*art(?:\.|[ií]culo)\s*(\d+)/iu
const CLAUSE = /^\s*\*\*\s*([a-z]\)[^*]{2,90})\*\*/iu
const ENTITIES: Record<string, string> = { "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&amp;": "&" }

const lengthOf = (text: string): number => [...text].length

const inline = (text: string): string =>
  text
    .replace(/!\[[^\]]*\]\([^)]*\)/gu, " ")
    .replace(/<\/?u>/giu, "")
    .replace(/<br\s*\/?>/giu, " ")
    .replace(/(?<!\\)\*\*/gu, "")
    .replace(/(?<![\\\p{L}\d_])__(?=\S)(.+?)(?<=[^\s\\])__(?![\p{L}\d_])/gu, "$1")
    .replace(/\\([\\`*_{}[\]()#+\-.!|>~])/gu, "$1")
    .replace(/&(?:lt|gt|quot|#39|amp);/gu, (entity) => ENTITIES[entity])
    .replace(PRIVATE_BULLETS, "•")
    .replace(CONTROL, " ")
    .replace(/[ \t\u00a0]+/gu, " ")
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
    .map((cell) => ({ text: inline(cell), spans: "", width: 1 }))
}

const withRows = (table: Table): Table => (table.rows.length > 0 ? table : { ...table, header: [], rows: table.header })

function markdownTable(lines: string[]): Block {
  const separator = lines[1] !== undefined && /^\|[\s:|-]+\|?$/u.test(lines[1].trim())
  const rows = lines.filter((_, index) => !(separator && index === 1)).map(markdownRow)
  const headed = separator && rows[0].filter((cell) => cell.text !== "").length * 2 >= rows[0].length
  return withRows({ kind: "table", header: headed ? [rows[0]] : [], rows: (headed ? rows.slice(1) : rows).filter(isFilled) })
}

function htmlTable(html: string): Block {
  const header: Row[] = []
  const rows: Row[] = []
  let open: { cell: Cell; column: number; left: number }[] = []
  for (const [, content] of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/giu)) {
    const cells = [...content.matchAll(/<(t[dh])([^>]*)>([\s\S]*?)<\/\1>/giu)]
    const row: Row = []
    const next: typeof open = []
    let column = 0
    const repeatMerged = (): void => {
      for (let merged = open.find((entry) => entry.column === column); merged !== undefined; merged = open.find((entry) => entry.column === column)) {
        row.push(merged.cell)
        if (merged.left > 1) next.push({ ...merged, left: merged.left - 1 })
        column += merged.cell.width
      }
    }
    for (const [, , attributes, text] of cells) {
      repeatMerged()
      const spanOf = (name: string): number => Math.max(1, Number(new RegExp(`\\b${name}="?(\\d+)`, "iu").exec(attributes)?.[1] ?? 1))
      const width = spanOf("colspan")
      const cell = { text: inline(text.replace(/\s+/gu, " ")), spans: width > 1 ? ` colspan="${width}"` : "", width }
      if (spanOf("rowspan") > 1) next.push({ cell, column, left: spanOf("rowspan") - 1 })
      row.push(cell)
      column += width
    }
    repeatMerged()
    open = next
    if (!isFilled(row)) continue
    if (rows.length === 0 && cells.every(([, tag]) => tag.toLowerCase() === "th")) header.push(row)
    else rows.push(row)
  }
  return withRows({ kind: "table", header, rows })
}

function articleOf(line: string): Label | null {
  const text = inline(line)
  const number = ARTICLE.exec(text)?.[1] ?? BOLD_ARTICLE.exec(line)?.[1]
  return number === undefined ? null : { level: ARTICLE_LEVEL, text: label(/^art[^\d]*\d+[\s.\-–:]*[^.\n]{0,90}/iu.exec(text)?.[0] ?? text), article: Number(number) }
}

function blocksOf(page: string): Block[] {
  const blocks: Block[] = []
  let paragraph: string[] = []
  const close = (): void => {
    const raw = paragraph.join("\n")
    const text = paragraph.map(inline).filter((line) => line !== "").join("\n")
    paragraph = []
    if (text === "") return
    const article = articleOf(raw)
    const clause = CLAUSE.exec(raw)
    const found = article ?? (clause ? { level: CLAUSE_LEVEL, text: label(inline(clause[1])) } : null)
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
      const article = articleOf(text)
      if (text !== "") blocks.push({ kind: "heading", level: article?.level ?? heading[1].length, text, label: article })
      continue
    }
    if (line.trim() === "") close()
    else if (/^\s*```/u.test(line)) continue
    else {
      if (CLAUSE.test(line) || articleOf(line) !== null) close()
      paragraph.push(line)
    }
  }
  close()
  return blocks
}

function looksLikeHeader(row: Row): boolean {
  return row.every((cell) => /\p{L}/u.test(cell.text) && !/\d\s*\/\s*[\p{L}\d]/u.test(cell.text))
}

function trailingTable(blocks: Block[]): Table | null {
  let rest = 0
  for (const block of [...blocks].reverse()) {
    if (block.kind === "table") return block
    rest += lengthOf(block.text)
    if (block.kind === "heading" || rest > MARGIN_CHARACTERS) return null
  }
  return null
}

function continueTable(blocks: Block[], previous: Table | null): void {
  if (previous === null || previous.header.length === 0) return
  let before = 0
  let titled = false
  for (const block of blocks) {
    if (block.kind === "table") {
      const own = block.header[0]
      if (own !== undefined && looksLikeHeader(own)) return
      const first = own ?? block.rows[0]
      if (first === undefined || widthOf(first) !== widthOf(previous.header[0])) return
      if (titled && !first.some((cell) => /^\p{Ll}/u.test(cell.text))) return
      block.rows = [...block.header, ...block.rows]
      block.header = previous.header
      return
    }
    before += lengthOf(block.text)
    titled ||= block.kind === "heading"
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
  private chapters: Label[] = []
  private lastArticle = 0

  open(level: number, text: string, article?: number): void {
    const entry = { level, text: label(text) }
    const chapter = CHAPTER.exec(entry.text)
    if (chapter !== null) {
      const rank = CHAPTER_RANKS[chapter[1][0].toLowerCase()]
      this.chapters = [...this.chapters.filter((known) => CHAPTER_RANKS[known.text[0].toLowerCase()] < rank), entry]
      this.path = [...this.chapters]
      return
    }
    const follows = article !== undefined && this.chapters.length > 0 && article > this.lastArticle
    this.path = follows ? [...this.chapters, entry] : [...this.path.filter((known) => known.level < level), entry]
    if (follows) this.lastArticle = article
    else if (article !== undefined) this.chapters = []
  }

  toString(): string {
    return this.path.map((entry) => entry.text).join(PATH_SEPARATOR)
  }
}

const PAGE_NUMBER = /^(?:p[aá]g(?:ina)?\.?\s*)?\d+(?:\s*(?:de|\/)\s*\d+)?$/iu
const EDGE_BLOCKS = 3
const REPEATED_PAGES = 3

function withoutRepeatedEdges(pages: Block[][]): Block[][] {
  const keyOf = (block: Block): string | null => {
    if (block.kind === "table" || lengthOf(block.text) > MARGIN_CHARACTERS) return null
    return PAGE_NUMBER.test(block.text) ? "#" : block.text.toLowerCase().replace(/\s+/gu, "")
  }
  const isEdge = (index: number, blocks: Block[]): boolean => index < EDGE_BLOCKS || index >= blocks.length - EDGE_BLOCKS
  const counts = new Map<string, number>()
  for (const blocks of pages) {
    const keys = new Set(blocks.flatMap((block, index) => (isEdge(index, blocks) ? (keyOf(block) ?? []) : [])))
    for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const limit = Math.max(REPEATED_PAGES, pages.length / 3)
  const seen = new Set<string>()
  return pages.map((blocks) =>
    blocks.filter((block, index) => {
      const key = isEdge(index, blocks) ? keyOf(block) : null
      if (key === null || (counts.get(key) ?? 0) < limit) return true
      const first = !seen.has(key)
      seen.add(key)
      return first
    }),
  )
}

function rowText(header: Row[], row: Row): string {
  const names = header.length === 1 && widthOf(header[0]) === row.length ? header[0] : []
  return row.flatMap((cell, index) => (cell.text === "" ? [] : [names[index]?.text ? `${names[index].text}: ${cell.text}` : cell.text])).join("\n")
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

  for (const [index, blocks] of withoutRepeatedEdges(pages.map(blocksOf)).entries()) {
    if (hasBody) flush()
    page = index + 1
    continueTable(blocks, previous)
    for (const block of blocks) {
      if (block.kind === "heading") {
        if (hasBody) flush()
        sections.open(block.level, block.text, block.label?.article)
        add(block.text, lengthOf(block.text), lengthOf(block.text) > LABEL_CHARACTERS * 2)
        continue
      }
      if (block.kind === "text") {
        if (block.label !== null) {
          if (hasBody) flush()
          sections.open(block.label.level, block.label.text, block.label.article)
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
        if (characters > CHUNK_CHARACTERS * 2) {
          close()
          for (const piece of pieces(rowText(block.header, row))) add(piece, lengthOf(piece), true)
          continue
        }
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
