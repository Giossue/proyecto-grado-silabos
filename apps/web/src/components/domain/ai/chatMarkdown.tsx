import { Fragment, type ReactNode } from "react"

export type ChatMarkdownOptions = {
  /** What to show for a citation «[n]»; null keeps it as text. Without it, «[n]» is always text. */
  citation?: (n: number) => ReactNode | null
  /** Show «*text*» in italics; without it the asterisks stay as text. */
  italic?: boolean
}

const BOLD = String.raw`\*\*[^*]+\*\*`
// Asterisks glued to letters, digits or another asterisk (2*3*4, **a*b**) and ones around signs ((*), *.pdf) stay text.
const ITALIC = String.raw`(?<![\p{L}\p{N}*])\*(?=[\p{L}\p{N}(¿¡"«])[^*]+?(?<=[\p{L}\p{N}).?!"»])\*(?![\p{L}\p{N}*])`
const CITATION = String.raw`\[\d{1,3}\]`
const WHOLE_ITALIC = new RegExp(`^${ITALIC}$`, "u")

const inline = (text: string, { citation, italic }: ChatMarkdownOptions): ReactNode[] =>
  text
    .split(new RegExp(`(${[BOLD, ...(italic ? [ITALIC] : []), ...(citation ? [CITATION] : [])].join("|")})`, "gu"))
    .filter(Boolean)
    .map((part, index) => {
      if (part.length > 4 && part.startsWith("**") && part.endsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>
      if (italic && WHOLE_ITALIC.test(part)) return <em key={index}>{part.slice(1, -1)}</em>
      const cited = citation && /^\[(\d+)\]$/.exec(part)
      const shown = cited ? citation(Number(cited[1])) : null
      return shown == null ? part : <Fragment key={index}>{shown}</Fragment>
    })

type ListBlock = { ordered: boolean; items: Array<{ text: string; children: ListBlock | null }> }

const listElement = (list: ListBlock, key: number, nested: boolean, options: ChatMarkdownOptions): ReactNode => {
  const items = list.items.map((item, index) => (
    <li key={index}>
      {inline(item.text, options)}
      {item.children ? listElement(item.children, 0, true, options) : null}
    </li>
  ))
  if (list.ordered) return <ol key={key} className={nested ? "list-decimal pl-6" : "list-decimal pl-8"}>{items}</ol>
  return <ul key={key} className={nested ? "list-[circle] pl-5" : "list-disc pl-5"}>{items}</ul>
}

export const renderChatMarkdown = (text: string, options: ChatMarkdownOptions = {}): ReactNode[] => {
  const blocks: ReactNode[] = []
  const open: { list: ListBlock | null } = { list: null }
  let paragraph: string[] = []
  const flushParagraph = (): void => {
    if (paragraph.length) blocks.push(<p key={blocks.length}>{inline(paragraph.join(" "), options)}</p>)
    paragraph = []
  }
  const flushList = (): void => {
    if (open.list) blocks.push(listElement(open.list, blocks.length, false, options))
    open.list = null
  }
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    const bullet = /^[-*•]\s+(.*)$/.exec(line)
    const numbered = /^\d+[.)]\s+(.*)$/.exec(line)
    const heading = /^#{1,6}\s+(.*)$/.exec(line)
    if (bullet || numbered) {
      flushParagraph()
      const ordered = Boolean(numbered)
      const item = { text: (bullet ?? numbered)![1]!, children: null }
      // An item indented under another one goes in its sublist (one level deep).
      const parent = raw.length - raw.trimStart().length >= 2 ? open.list?.items.at(-1) : undefined
      if (parent) {
        parent.children ??= { ordered, items: [] }
        parent.children.items.push(item)
      } else {
        if (open.list && open.list.ordered !== ordered) flushList()
        open.list ??= { ordered, items: [] }
        open.list.items.push(item)
      }
    } else if (heading) {
      flushParagraph()
      flushList()
      blocks.push(<p key={blocks.length} className="font-semibold">{inline(heading[1]!, options)}</p>)
    } else if (line === "") {
      flushParagraph()
      flushList()
    } else {
      flushList()
      paragraph.push(line)
    }
  }
  flushParagraph()
  flushList()

  return blocks
}
