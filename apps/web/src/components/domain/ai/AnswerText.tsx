"use client"

import { createContext, memo, useContext, type ReactNode } from "react"
import Markdown, { type Components } from "react-markdown"
import remarkGfm from "remark-gfm"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

type TreeNode = {
  type: string
  tagName?: string
  value?: string
  properties?: Record<string, unknown>
  children?: TreeNode[]
  position?: { start: { offset?: number }; end: { offset?: number } }
}
type Citation = (n: number) => ReactNode | null

const CITED = /(\[\d{1,3}\])/u
const ALPHANUMERIC = /[\p{L}\p{N}]/u
const ITALIC_START = /^[\p{L}\p{N}(¿¡"«]/u
const ITALIC_END = /[\p{L}\p{N}).?!"»]$/u

const CitationContext = createContext<Citation>(() => null)

const replaceNodes = (parent: TreeNode, replace: (node: TreeNode) => TreeNode[]): void => {
  parent.children = parent.children?.flatMap((node) => {
    if (node.tagName === "code") return [node]
    replaceNodes(node, replace)
    return replace(node)
  })
}

const literalAsterisks = () => (tree: TreeNode, file: { value: unknown }) => {
  const source = String(file.value)
  replaceNodes(tree, (node) => {
    if (node.type !== "emphasis") return [node]
    const start = node.position?.start.offset ?? 0
    const end = node.position?.end.offset ?? 0
    const text = source.slice(start + 1, end - 1)
    const glued = ALPHANUMERIC.test(source[start - 1] ?? "") || ALPHANUMERIC.test(source[end] ?? "")
    if (!glued && ITALIC_START.test(text) && ITALIC_END.test(text)) return [node]
    const mark: TreeNode = { type: "text", value: source[start] }
    return [mark, ...(node.children ?? []), mark]
  })
}

const citedNumbers = () => (tree: TreeNode) => {
  replaceNodes(tree, (node) => {
    if (node.type !== "text" || !CITED.test(node.value ?? "")) return [node]
    return node.value!.split(CITED).filter(Boolean).map((value): TreeNode => {
      const text: TreeNode = { type: "text", value }
      return CITED.test(value) ? { type: "element", tagName: "cite", properties: {}, children: [text] } : text
    })
  })
}

const NESTED_TOO_DEEP = /^((?:[ \t]*(?:>|[-*+][ \t]|\d{1,9}[.)][ \t])){4})(?:[ \t]*(?:>|[-*+][ \t]|\d{1,9}[.)][ \t]))+/gmu
const GLUED_AFTER_LIST_OR_TABLE = /^((?:[ \t]*(?:[-*+]|\d{1,3}[.)]) |\|).*)\n(?![\s|]|[-*+] |\d{1,3}[.)] )/gmu

const readable = (text: string): string =>
  text
    .replace(/^([ \t]*)•[ \t]+/gmu, "$1- ")
    .replace(NESTED_TOO_DEEP, "$1")
    .replace(GLUED_AFTER_LIST_OR_TABLE, "$1\n\n")
    .replace(/^(\d{1,3}[.)] .*)((?:\n {2}\S.*)+)/gmu, (_match, item: string, nested: string) => item + nested.replaceAll("\n  ", "\n    "))

function Cite({ children }: { children?: ReactNode }) {
  const citation = useContext(CitationContext)
  return citation(Number(String(children).slice(1, -1))) ?? children
}

const Heading = ({ children }: { children?: ReactNode }) => <p className="font-semibold">{children}</p>

const COMPONENTS: Components = {
  a: ({ children, href = "" }) => (href === "" || href.endsWith(String(children)) ? children : <>{children} ({href})</>),
  blockquote: ({ children }) => <blockquote className="border-l-2 pl-3 text-muted-foreground">{children}</blockquote>,
  cite: Cite,
  code: ({ children }) => <code className="rounded-sm bg-muted px-1">{children}</code>,
  h1: Heading,
  h2: Heading,
  h3: Heading,
  h4: Heading,
  h5: Heading,
  h6: Heading,
  img: ({ alt }) => alt ?? null,
  ol: ({ children, start }) => <ol start={start} className="list-decimal pl-8 [&_ol]:pl-6">{children}</ol>,
  pre: ({ children }) => <pre className="overflow-x-auto rounded-md bg-muted p-2">{children}</pre>,
  table: ({ children }) => <Table cards={false} label="Tabla de la respuesta" className="text-sm has-[th:nth-child(5)]:[&_td]:min-w-40">{children}</Table>,
  tbody: ({ children }) => <TableBody>{children}</TableBody>,
  td: ({ children, style }) => <TableCell style={style} className="align-top">{children}</TableCell>,
  th: ({ children, style }) => <TableHead style={style} className="h-auto py-2 align-bottom whitespace-normal">{children}</TableHead>,
  thead: ({ children }) => <TableHeader>{children}</TableHeader>,
  tr: ({ children }) => <TableRow>{children}</TableRow>,
  ul: ({ children }) => <ul className="list-disc pl-5 [&_ul]:list-[circle]">{children}</ul>,
}

const Body = memo(function Body({ text }: { text: string }) {
  return (
    <Markdown remarkPlugins={[[remarkGfm, { singleTilde: false }], literalAsterisks]} rehypePlugins={[citedNumbers]} components={COMPONENTS}>
      {readable(text)}
    </Markdown>
  )
})

const noCitation: Citation = () => null

export function AnswerText({ text, citation = noCitation }: { text: string; citation?: Citation }) {
  return (
    <CitationContext value={citation}>
      <div className="flex min-w-0 flex-col gap-2 break-words">
        <Body text={text} />
      </div>
    </CitationContext>
  )
}
