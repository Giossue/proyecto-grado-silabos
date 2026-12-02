import { isText, type ValueSchema } from "@silabos/shared/lib/blocks/types"
import { given } from "./blockDefinition"
import { blockKinds } from "./blockLinks"
import { isPhpArray, list, phpString, phpTrim, record, type PhpRecord } from "./phpValues"
import { isDocument, type TemplateDefinition } from "./templateRuntime"

const LISTS = ["bulletList", "orderedList"]
const LINES = ["paragraph", "heading"]
// Text pasted from PDFs or Word often leaves lines holding only no-break or zero-width spaces.
const BLANKS_AT_EDGES = /^[\s\u200b\u200c\u200d\u2060\ufeff]+|[\s\u200b\u200c\u200d\u2060\ufeff]+$/gu

function textOf(node: unknown): string {
  const type = given(node, "type")
  if (type === "text") return phpString(given(node, "text") ?? "")
  if (type === "hardBreak") return "\n"
  const children = list(given(node, "content") ?? []).map(textOf)
  return children.join(LINES.includes(phpString(type)) ? "" : "\n")
}

function entriesOf(nodes: unknown[]): string[] {
  return nodes.flatMap((node) => {
    const type = phpString(given(node, "type"))
    if (LISTS.includes(type)) return list(given(node, "content") ?? []).map(textOf)
    if (LINES.includes(type)) return [textOf(node)]
    return entriesOf(list(given(node, "content") ?? []))
  })
}

function singleTextList(block: unknown): [string, PhpRecord] | null {
  const fields = Object.entries(record(given(block, "value") ?? {}))
  if (fields.length !== 1) return null
  const [key, schema] = fields[0]!
  const items = given(schema, "items")
  return given(schema, "type") === "array" && isPhpArray(items) && isText(items as ValueSchema) ? [key, record(schema)] : null
}

export function listFromText(template: unknown, stored: unknown, definition: TemplateDefinition): PhpRecord | null {
  const nodes = list(given(template, "content") ?? [])
  if (!isDocument(template) || !isDocument(stored) || nodes.length !== 1 || blockKinds(template).length !== 1 || blockKinds(stored).length > 0) return null
  const attrs = record(given(nodes[0], "attrs"))
  const target = singleTextList(definition.blocks[phpString(attrs.kind)])
  if (target === null) return null
  const [key, schema] = target
  const limit = Number(given(given(schema, "items"), "maxLength") ?? 1000)
  const written = entriesOf(list(given(stored, "content") ?? []))
    .map((text) => phpTrim(text.replace(BLANKS_AT_EDGES, "")))
    .filter((text) => text !== "")
  const maximum = Math.max(1, Number(schema.maxItems ?? 100))
  const kept = written.length > maximum ? [...written.slice(0, maximum - 1), written.slice(maximum - 1).join("\n")] : written
  const entries = kept.map((text) => Array.from(text).slice(0, limit).join(""))
  if (entries.length === 0) return null
  return { ...record(template), content: [{ ...record(nodes[0]), attrs: { ...attrs, value: { [key]: entries } } }] }
}
