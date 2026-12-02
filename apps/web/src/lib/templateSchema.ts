import { branches, described, isObject, resolved, type JsonSchema } from "@/lib/templateCode"

export type JsonObject = Record<string, unknown>
export type ChoiceValue = string | number | boolean
export type Control =
  | { kind: "text" }
  | { kind: "number"; integer: boolean }
  | { kind: "boolean" }
  | { kind: "choice"; values: ChoiceValue[]; labels?: string[] }
  | { kind: "options" }
  | { kind: "fields" }
  | { kind: "rules"; catalog: string[] }
  | { kind: "code" }
export type SchemaProperty = { name: string; label: string; description: string; control: Control; required: boolean }
export type DataType = { value: string; label: string }
export type PlacedErrors = { at: Record<string, string[]>; rest: string[] }

const FIELDS_REF = "#/$defs/shortFields"
const DATA_REF = "#/$defs/dato"
const BLOCK_REF = "#/$defs/shortBlock"
const VARIABLE_REF = "#/$defs/variable"
const FORMER_NAME = /^Nombre anterior/u
const TYPE_KEY = "tipo"

const LABELS: Record<string, string> = {
  titulo: "Título",
  mensaje_error: "Mensaje de error",
  visible_si: "Mostrar solo si",
  max_caracteres: "Máximo de caracteres",
  min_caracteres: "Mínimo de caracteres",
  maximo: "Máximo",
  minimo: "Mínimo",
  inicial: "Al empezar",
  decimales: "Decimales",
  numerar: "Numerar filas nuevas",
  opciones: "Opciones",
  campos: "Datos",
  elemento: "Elemento",
  propiedades: "Propiedades",
  reglas: "Reglas",
  catalogo: "Catálogo de la biblioteca",
  diseño: "Diseño",
  etiqueta: "Nombre",
  fuente: "De dónde sale",
  ejemplo: "Ejemplo",
  formato: "Formato",
  igual_a: "Igual a",
}

const VALUE_LABELS: Record<string, string> = { numero: "Número" }

const RULE_LABELS: Record<string, string> = {
  semanas_maximas: "Las unidades no suman más semanas que el período",
  unidades_sin_nombre: "Cada unidad tiene nombre y resultado de aprendizaje",
  unidades_sin_semanas: "Cada unidad tiene al menos una semana",
  semanas_unidades_incompletas: "Las unidades reparten todas las semanas del período",
  horas_unidades_no_coinciden: "Las horas de las unidades suman las de la asignatura",
  libros_sin_titulo: "Cada libro tiene título",
}

const humanized = (name: string): string => {
  const words = name.replaceAll("_", " ").trim()
  return words ? words[0]!.toUpperCase() + words.slice(1) : name
}

export const propertyLabel = (name: string): string => LABELS[name] ?? humanized(name)
export const ruleLabel = (name: string): string => RULE_LABELS[name] ?? humanized(name)
export const typeLabel = (value: string): string => humanized(value)

const isChoice = (value: unknown): value is ChoiceValue => ["string", "number", "boolean"].includes(typeof value)
const typesOf = (schema: JsonSchema): string[] => (Array.isArray(schema.type) ? schema.type : [schema.type]).filter((type): type is string => typeof type === "string")

function enumOf(root: JsonSchema, schema: unknown): string[] {
  for (const branch of branches(root, schema)) {
    if (Array.isArray(branch.enum) && branch.enum.every((value) => typeof value === "string")) return branch.enum as string[]
  }
  return []
}

export function controlOf(root: JsonSchema, schema: unknown): Control | null {
  if (isObject(schema) && schema.$ref === FIELDS_REF) return { kind: "fields" }
  const own = resolved(root, schema)
  if (!own) return { kind: "code" }
  if (own.const !== undefined) return null
  if (Array.isArray(own.enum) && own.enum.length && own.enum.every(isChoice)) return { kind: "choice", values: own.enum }
  const types = typesOf(own)
  if (types.length === 1 && !own.anyOf && !own.oneOf) {
    const [type] = types
    if (type === "boolean") return { kind: "boolean" }
    if (type === "integer" || type === "number") return { kind: "number", integer: type === "integer" }
    if (type === "string") return { kind: "text" }
    if (type === "object" && !own.properties && isObject(own.propertyNames)) {
      const each = resolved(root, own.additionalProperties)
      if (each && typesOf(each).join() === "string" && !each.anyOf) return { kind: "options" }
    }
    if (type === "array") {
      const catalog = enumOf(root, own.items)
      if (catalog.length) return { kind: "rules", catalog }
    }
  }
  return { kind: "code" }
}

function propertiesOf(root: JsonSchema, schema: JsonSchema | null, skip: string[] = []): SchemaProperty[] {
  if (!schema || !isObject(schema.properties)) return []
  const required = new Set(Array.isArray(schema.required) ? schema.required : [])
  return Object.entries(schema.properties).flatMap(([name, property]): SchemaProperty[] => {
    if (skip.includes(name)) return []
    const control = controlOf(root, property)
    if (!control) return []
    return [{ name, label: propertyLabel(name), description: described(root, property) ?? "", control, required: required.has(name) }]
  })
}

export function blockProperties(root: JsonSchema): SchemaProperty[] {
  return propertiesOf(root, resolved(root, { $ref: BLOCK_REF }))
}

function dataBranches(root: JsonSchema): Array<{ values: string[]; schema: JsonSchema }> {
  const catalog = resolved(root, { $ref: DATA_REF })
  if (!catalog) return []
  return branches(root, catalog).flatMap((branch) => {
    const type = isObject(branch.properties) ? resolved(root, branch.properties[TYPE_KEY]) : null
    if (!type) return []
    const values = Array.isArray(type.enum) ? type.enum.filter((value): value is string => typeof value === "string") : typeof type.const === "string" ? [type.const] : []
    return values.length ? [{ values, schema: branch }] : []
  })
}

function currentEnum(root: JsonSchema, schema: unknown): string[] {
  const own = resolved(root, schema)
  const first = own && Array.isArray(own.anyOf) ? resolved(root, own.anyOf[0]) : null
  return first && Array.isArray(first.enum) && first.enum.every((value) => typeof value === "string") ? (first.enum as string[]) : []
}

export function variableProperties(root: JsonSchema, sourceLabel: (value: string) => string = (value) => value): SchemaProperty[] {
  const schema = resolved(root, { $ref: VARIABLE_REF })
  if (!schema || !isObject(schema.properties)) return []
  return Object.entries(schema.properties).flatMap(([name, property]): SchemaProperty[] => {
    const description = described(root, property) ?? ""
    if (FORMER_NAME.test(description)) return []
    const values = currentEnum(root, property)
    const control: Control | null = values.length ? { kind: "choice", values, labels: values.map((value) => (name === "fuente" ? sourceLabel(value) : (VALUE_LABELS[value] ?? typeLabel(value)))) } : controlOf(root, property)
    if (!control) return []
    return [{ name, label: propertyLabel(name), description, control, required: name === "etiqueta" || name === "fuente" }]
  })
}

export function dataTypes(root: JsonSchema): DataType[] {
  return dataBranches(root).flatMap((branch) => branch.values.map((value) => ({ value, label: typeLabel(value) })))
}

function dataSchema(root: JsonSchema, field: unknown): JsonSchema | null {
  if (!isObject(field) || typeof field[TYPE_KEY] !== "string") return null
  return dataBranches(root).find((branch) => branch.values.includes(field[TYPE_KEY] as string))?.schema ?? null
}

export function fieldProperties(root: JsonSchema, field: unknown): SchemaProperty[] | null {
  const schema = dataSchema(root, field)
  return schema ? propertiesOf(root, schema, [TYPE_KEY]) : null
}

export function shownProperties(properties: SchemaProperty[], value: JsonObject): SchemaProperty[] {
  return properties.filter((property) => property.control.kind !== "code" || value[property.name] !== undefined)
}

export function withProperty(object: JsonObject, name: string, value: unknown): JsonObject {
  if (value === undefined) return Object.fromEntries(Object.entries(object).filter(([key]) => key !== name))
  if (Object.prototype.hasOwnProperty.call(object, name)) return Object.fromEntries(Object.entries(object).map(([key, item]) => [key, key === name ? value : item]))
  return { ...object, [name]: value }
}

export function newKey(taken: string[], base: string): string {
  let index = 1
  while (taken.includes(`${base}_${index}`)) index += 1
  return `${base}_${index}`
}

export const newOption = (taken: string[]): [string, string] => {
  const key = newKey(taken, "opcion")
  return [key, `Opción ${key.slice("opcion_".length)}`]
}

export const newField = (taken: string[]): [string, JsonObject] => {
  const key = newKey(taken, "dato")
  return [key, { tipo: "texto", titulo: `Dato ${key.slice("dato_".length)}` }]
}

function requiredOf(schema: JsonSchema): string[] {
  const own = Array.isArray(schema.required) ? schema.required.filter((name): name is string => typeof name === "string") : []
  const first = Array.isArray(schema.oneOf) ? schema.oneOf.find(isObject) : undefined
  const alternative = first && Array.isArray(first.required) ? first.required.filter((name): name is string => typeof name === "string") : []
  return [...own, ...alternative]
}

export function retyped(root: JsonSchema, field: unknown, type: string): JsonObject {
  const schema = dataSchema(root, { [TYPE_KEY]: type })
  const old = isObject(field) ? field : {}
  if (!schema) return { ...old, [TYPE_KEY]: type }
  const properties = isObject(schema.properties) ? schema.properties : {}
  let next: JsonObject = { [TYPE_KEY]: type, ...Object.fromEntries(Object.entries(old).filter(([key]) => key !== TYPE_KEY && Object.prototype.hasOwnProperty.call(properties, key))) }
  for (const name of requiredOf(schema)) {
    if (name === TYPE_KEY || next[name] !== undefined) continue
    const control = controlOf(root, properties[name])
    if (control?.kind === "options") next = { ...next, [name]: Object.fromEntries([newOption([])]) }
    if (control?.kind === "fields") next = { ...next, [name]: Object.fromEntries([newField([])]) }
  }
  return next
}

function collect(root: JsonSchema, properties: SchemaProperty[], value: JsonObject, base: string, out: Set<string>): void {
  const at = (name: string): string => (base ? `${base}.${name}` : name)
  for (const property of shownProperties(properties, value)) {
    const path = at(property.name)
    out.add(path)
    const current = value[property.name]
    if (property.control.kind === "options" && isObject(current)) Object.keys(current).forEach((_, index) => out.add(`${path}.${index}`))
    if (property.control.kind === "rules" && Array.isArray(current)) current.forEach((_, index) => out.add(`${path}.${index}`))
    if (property.control.kind === "fields" && isObject(current)) {
      for (const [key, field] of Object.entries(current)) {
        const fieldPath = `${path}.${key}`
        out.add(fieldPath)
        const own = fieldProperties(root, field)
        if (!own || !isObject(field)) continue
        out.add(`${fieldPath}.${TYPE_KEY}`)
        collect(root, own, field, fieldPath, out)
      }
    }
  }
}

export function controlPaths(root: JsonSchema, code: JsonObject): Set<string> {
  const out = new Set<string>()
  collect(root, blockProperties(root), code, "", out)
  return out
}

const MESSAGE_PATH = /^(tablas\.[^\s:]+): ([\s\S]*)$/

export function placeErrors(paths: Set<string>, errors: Record<string, string[]>, kind: string): PlacedErrors {
  const at: Record<string, string[]> = {}
  const rest: string[] = []
  const prefix = `tablas.${kind}.`
  for (const [key, messages] of Object.entries(errors)) {
    for (const message of messages) {
      const found = MESSAGE_PATH.exec(message)
      const full = found ? found[1]! : key
      const text = found ? message : `${key}: ${message}`
      const relative = full.startsWith(prefix) ? full.slice(prefix.length) : null
      const best = relative === null ? null : [...paths].filter((path) => relative === path || relative.startsWith(`${path}.`)).sort((left, right) => right.length - left.length)[0]
      if (best) (at[best] ??= []).push(text)
      else rest.push(text)
    }
  }
  return { at, rest }
}
