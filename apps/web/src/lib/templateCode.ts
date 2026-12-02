export type JsonSchema = { [key: string]: unknown }
export type CodePart = "section" | "table" | "template"
export type SchemaError = { code?: string; message?: string; data?: Record<string, unknown> }
export type CodeHelp = { description: string; type: string }

const PART_REFS: Record<Exclude<CodePart, "template">, string> = { section: "#/$defs/section", table: "#/$defs/shortBlock" }
const TYPE_NAMES: Record<string, string> = {
  string: "texto",
  number: "número",
  integer: "número entero",
  boolean: "true o false",
  object: "objeto",
  array: "lista",
  null: "null",
}

export const isObject = (value: unknown): value is JsonSchema => typeof value === "object" && value !== null && !Array.isArray(value)
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : value === undefined ? [] : [value])

export function partSchema(full: JsonSchema, part: CodePart): JsonSchema {
  if (part === "template") return full
  return { $schema: full.$schema, title: full.title, $defs: full.$defs, $ref: PART_REFS[part] }
}

export function resolved(root: JsonSchema, schema: unknown, seen = new Set<string>()): JsonSchema | null {
  if (!isObject(schema)) return null
  const ref = schema.$ref
  if (typeof ref !== "string" || !ref.startsWith("#/") || seen.has(ref)) return schema
  seen.add(ref)
  const target = ref
    .slice(2)
    .split("/")
    .reduce<unknown>((node, segment) => (isObject(node) ? node[segment.replaceAll("~1", "/").replaceAll("~0", "~")] : undefined), root)
  return resolved(root, target, seen)
}

export function branches(root: JsonSchema, schema: unknown): JsonSchema[] {
  const own = resolved(root, schema)
  if (!own) return []
  const nested = ["anyOf", "oneOf", "allOf"].flatMap((key) => listOf(own[key]).flatMap((branch) => branches(root, branch)))
  return [own, ...nested]
}

function children(root: JsonSchema, schema: unknown, segment: string): unknown[] {
  return branches(root, schema).flatMap((branch) => {
    const properties = isObject(branch.properties) ? branch.properties : {}
    if (Object.prototype.hasOwnProperty.call(properties, segment)) return [properties[segment]]
    if (/^\d+$/.test(segment) && branch.items !== undefined) return [branch.items]
    if (isObject(branch.additionalProperties)) return [branch.additionalProperties]
    return []
  })
}

export function described(root: JsonSchema, schema: unknown): string | null {
  if (!isObject(schema)) return null
  if (typeof schema.description === "string") return schema.description
  for (const branch of branches(root, schema)) if (typeof branch.description === "string") return branch.description
  return null
}

function typeOf(root: JsonSchema, schema: unknown): string {
  for (const branch of branches(root, schema)) {
    if (Array.isArray(branch.enum)) return `Uno de: ${branch.enum.map((value) => JSON.stringify(value)).join(", ")}`
    if (branch.const !== undefined) return `Siempre ${JSON.stringify(branch.const)}`
    const types = listOf(branch.type).filter((type): type is string => typeof type === "string")
    if (types.length) return types.map((type) => TYPE_NAMES[type] ?? type).join(" o ")
  }
  return ""
}

export function pointerSegments(pointer: string): string[] {
  return pointer
    .replace(/^#/, "")
    .split("/")
    .filter((segment) => segment !== "")
    .map((segment) => segment.replaceAll("~1", "/").replaceAll("~0", "~"))
}

export function codeHelp(root: JsonSchema, pointer: string): CodeHelp | null {
  let nodes: unknown[] = [root]
  for (const segment of pointerSegments(pointer)) {
    nodes = nodes.flatMap((node) => children(root, node, segment))
    if (!nodes.length) return null
  }
  const description = nodes.map((node) => described(root, node)).find((text): text is string => text !== null) ?? ""
  const type = nodes.map((node) => typeOf(root, node)).find((text) => text !== "") ?? ""
  return description || type ? { description, type } : null
}

const quoted = (value: unknown): string => `«${String(value)}»`

export function lintMessage(error: SchemaError): string {
  const data = error.data ?? {}
  switch (error.code) {
    case "no-additional-properties-error":
      return `La clave ${quoted(data.property)} no va aquí. Revise el nombre o quítela.`
    case "required-property-error":
      return `Falta la clave ${quoted(data.key)}.`
    case "type-error":
      return `Debe ser ${listOf(data.expected).map((type) => TYPE_NAMES[String(type)] ?? String(type)).join(" o ")}.`
    case "enum-error":
      return `Use uno de estos valores: ${listOf(data.values).map((value) => JSON.stringify(value)).join(", ")}.`
    case "const-error":
      return `Debe ser ${JSON.stringify(data.expected)}.`
    case "max-length-error":
      return `Es demasiado largo: hasta ${String(data.maxLength)} caracteres.`
    case "min-length-error":
      return `Es demasiado corto: al menos ${String(data.minLength)} caracteres.`
    case "pattern-error":
    case "invalid-property-name-error":
      return "Use minúsculas sin tildes, números y _, y empiece con una letra."
    case "minimum-error":
      return `Debe ser ${String(data.minimum)} o más.`
    case "maximum-error":
      return `Debe ser ${String(data.maximum)} o menos.`
    case "min-items-error":
      return `Necesita al menos ${String(data.minItems)} elementos.`
    case "max-items-error":
      return `Admite hasta ${String(data.maxItems)} elementos.`
    case "min-properties-error":
      return `Necesita al menos ${String(data.minProperties)} claves.`
    case "any-of-error":
    case "one-of-error":
    case "all-of-error":
      return "No tiene una forma válida. Revise sus claves y valores con la ayuda del cursor."
    default:
      return "El valor no es válido."
  }
}

export function syntaxProblem(text: string): { from: number; message: string } | null {
  if (text.trim() === "") return { from: 0, message: "Escriba el bloque en JSON." }
  try {
    JSON.parse(text)
    return null
  } catch (reason) {
    const detail = reason instanceof Error ? reason.message : ""
    const position = /position (\d+)/.exec(detail)
    const from = position ? Math.min(Number(position[1]), text.length) : text.length
    return { from, message: "El JSON no es válido aquí: revise comas, comillas, llaves y corchetes." }
  }
}

export function sameJson(left: string, right: string): boolean {
  try {
    return JSON.stringify(JSON.parse(left)) === JSON.stringify(JSON.parse(right))
  } catch {
    return false
  }
}
