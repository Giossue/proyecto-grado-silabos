import { isText, type ValueSchema } from "@silabos/shared/lib/blocks/types"
import { given } from "./blockDefinition"
import { isPhpArray, isRecord, list, phpString, record, type PhpRecord } from "./phpValues"

export const SAME_COUNT = "sameCountAs"
export const COPY_FROM = "copyFrom"
const SHORT_NAMES: Record<string, string> = { [SAME_COUNT]: "misma_cantidad_que", [COPY_FROM]: "copiar_de" }

export type LinkedField = { key: unknown; content: unknown }
export type BlockLink = { name: string; target: string; where: string; path: string }

function plainItems(schema: PhpRecord): boolean {
  const items = record(schema.items)
  return items.type === "object" && Object.keys(items).every((key) => key === "type" || key === "properties")
}

function linksIn(schema: PhpRecord, where: string, path: string): BlockLink[] {
  const own = [SAME_COUNT, COPY_FROM].filter((name) => typeof schema[name] === "string").map((name) => ({ name, target: phpString(schema[name]), where: `${where}.${SHORT_NAMES[name]}`, path }))
  if (schema.type === "object") return [...own, ...fieldLinks(schema.properties, `${where}.campos`, path)]
  if (schema.type !== "array") return own
  if (plainItems(schema)) return [...own, ...fieldLinks(record(schema.items).properties, `${where}.campos`, path)]
  return [...own, ...linksIn(record(schema.items), `${where}.elemento`, path)]
}

function fieldLinks(fields: unknown, where: string, path: string): BlockLink[] {
  return Object.entries(isRecord(fields) ? fields : {}).flatMap(([key, schema]) => (isPhpArray(schema) ? linksIn(record(schema), `${where}.${key}`, path === "" ? key : `${path}.${key}`) : []))
}

export function blockLinks(kind: string, block: unknown): BlockLink[] {
  return fieldLinks(given(block, "value"), `blocks.${kind}.campos`, "")
}

export function blockKinds(content: unknown): string[] {
  return list(given(content, "content") ?? [])
    .filter((node) => given(node, "type") === "documentBlock" && typeof given(given(node, "attrs"), "kind") === "string")
    .map((node) => phpString(given(given(node, "attrs"), "kind")))
}

export function linkedSchema(value: unknown, path: string): PhpRecord | null {
  let schema: PhpRecord = { type: "object", properties: value }
  for (const segment of path.split(".")) {
    while (schema.type === "array") schema = record(schema.items)
    const next = schema.type === "object" ? given(schema.properties, segment) : null
    if (!isPhpArray(next)) return null
    schema = record(next)
  }
  return schema
}

export function splitLink(target: string): { key: string; path: string } {
  const at = target.indexOf("/")
  return { key: target.slice(0, at), path: target.slice(at + 1) }
}

function linkProblem(link: BlockLink, blocks: Record<string, unknown>, kindsByField: Map<string, string[]>): string | null {
  const { key, path } = splitLink(link.target)
  const kinds = (kindsByField.get(key) ?? []).filter((kind) => isPhpArray(blocks[kind]))
  if (kinds.length === 0) return `${link.where}: «${key}» no es un campo de la plantilla con una tabla.`
  const targets = kinds.map((kind) => linkedSchema(given(blocks[kind], "value"), path)).filter((schema) => schema !== null && schema.type === "array")
  if (targets.length === 0) return `${link.where}: «${link.target}» no es una lista de la tabla del campo «${key}».`
  if (link.name === COPY_FROM && !targets.some((schema) => isText(record(schema).items as ValueSchema))) {
    return `${link.where}: «${link.target}» no es una lista de textos de la tabla del campo «${key}».`
  }
  return null
}

export function linkProblems(blocks: Record<string, unknown>, fields: LinkedField[]): string[] {
  const kindsByField = new Map(fields.map((field) => [phpString(field.key), blockKinds(field.content)]))
  const used = new Set([...kindsByField.values()].flat())
  return Object.entries(blocks)
    .filter(([kind]) => used.has(kind))
    .flatMap(([kind, block]) => blockLinks(kind, block))
    .map((link) => linkProblem(link, blocks, kindsByField))
    .filter((problem): problem is string => problem !== null)
}

function entriesAt(value: unknown, segments: string[]): unknown[] | null {
  if (segments.length === 0) return Array.isArray(value) ? value : null
  if (Array.isArray(value)) {
    const found = value.map((item) => entriesAt(item, segments))
    return found.some((entries) => entries !== null) ? found.flatMap((entries) => entries ?? []) : null
  }
  const [segment, ...rest] = segments
  return isRecord(value) ? entriesAt(value[segment!], rest) : null
}

export function linkedEntries(document: unknown, path: string): unknown[] | null {
  for (const node of list(given(document, "content") ?? [])) {
    if (given(node, "type") !== "documentBlock") continue
    const entries = entriesAt(given(given(node, "attrs"), "value"), path.split("."))
    if (entries !== null) return entries
  }
  return null
}

function filled(value: unknown): boolean {
  if (typeof value === "string") return value.trim() !== ""
  if (typeof value === "number") return true
  if (Array.isArray(value)) return value.some(filled)
  return isRecord(value) && Object.values(value).some(filled)
}

export function filledCount(entries: unknown[]): number {
  return entries.filter(filled).length
}
