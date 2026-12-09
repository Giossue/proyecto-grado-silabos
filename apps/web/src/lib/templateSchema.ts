import type { Condition } from "@silabos/shared/lib/blocks/types"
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
  | { kind: "field" }
  | { kind: "condition" }
  | { kind: "rules"; catalog: string[] }
  | { kind: "code" }
export type SchemaProperty = { name: string; label: string; description: string; control: Control; required: boolean }
export type DataType = { value: string; label: string }
export type PlacedErrors = { at: Record<string, string[]>; rest: string[] }
export type SimpleCondition = Exclude<Condition, { not: Condition }>
export type ConditionSource = "value" | "prop" | "item" | "variable"
export type ConditionTest = "es" | "vacio" | "lleno" | "cero" | "no_cero"
export type ConditionTarget = { key: string; source: ConditionSource; path: string; label: string; kind: "text" | "number" | "choice"; options: Array<{ value: string; label: string }> }

const FIELDS_REF = "#/$defs/shortFields"
const FIELD_REF = "#/$defs/shortField"
const CONDITION_REF = "#/$defs/condicion"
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
  if (isObject(schema) && schema.$ref === FIELD_REF) return { kind: "field" }
  if (isObject(schema) && schema.$ref === CONDITION_REF) return { kind: "condition" }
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
  const single = properties.some((property) => property.control.kind === "field" && value[property.name] !== undefined)
  return properties.filter((property) => {
    if (value[property.name] !== undefined) return true
    if (property.control.kind === "code" || property.control.kind === "field") return false
    return !(single && property.control.kind === "fields")
  })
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
      for (const [key, field] of Object.entries(current)) collectField(root, field, `${path}.${key}`, out)
    }
    if (property.control.kind === "field") collectField(root, current, path, out)
  }
}

function collectField(root: JsonSchema, field: unknown, path: string, out: Set<string>): void {
  out.add(path)
  const own = fieldProperties(root, field)
  if (!own || !isObject(field)) return
  out.add(`${path}.${TYPE_KEY}`)
  collect(root, own, field, path, out)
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

const CONDITION_SOURCES: Array<[string, ConditionSource]> = [["campo", "value"], ["propiedad", "prop"], ["elemento", "item"], ["variable", "variable"]]
const CONDITION_CHECKS: Array<[string, "equals" | "empty" | "zero"]> = [["es_igual_a", "equals"], ["esta_vacio", "empty"], ["es_cero", "zero"]]
const YES_NO_CHOICES = [{ value: "si", label: "Sí" }, { value: "no", label: "No" }]
const TEXT_TYPES = ["texto", "texto largo"]
const NUMBER_TYPES = ["número", "horas"]
const GROUP_TYPE = "grupo"
const PROP_SUFFIX = " (texto fijo de la tabla)"
export const OTHER_TARGET = "Otro dato (no está en esta tabla)"

const fits = (check: string, expected: unknown): boolean =>
  check === "equals" ? expected === null || typeof expected === "string" || typeof expected === "number" : typeof expected === "boolean"

export function readCondition(raw: unknown): SimpleCondition | null {
  if (!isObject(raw) || Object.keys(raw).length !== 2) return null
  const source = CONDITION_SOURCES.find(([key]) => key in raw)
  const check = CONDITION_CHECKS.find(([key]) => key in raw)
  if (!source || !check || typeof raw[source[0]] !== "string" || !fits(check[1], raw[check[0]])) return null
  return { [source[1]]: raw[source[0]], [check[1]]: raw[check[0]] } as SimpleCondition
}

const sourceOf = (condition: SimpleCondition): [string, ConditionSource, string] => {
  const [key, name] = CONDITION_SOURCES.find(([, own]) => typeof condition[own] === "string") ?? CONDITION_SOURCES[0]!
  return [key, name, condition[name] ?? ""]
}

const checkOf = (condition: SimpleCondition): [string, unknown] => {
  const [key, name] = CONDITION_CHECKS.find(([, own]) => own in condition)!
  return [key, (condition as Record<string, unknown>)[name]]
}

export function writtenCondition(condition: SimpleCondition): JsonObject {
  const [source, , path] = sourceOf(condition)
  const [check, expected] = checkOf(condition)
  return { [source]: path, [check]: expected }
}

export function conditionTest(condition: SimpleCondition): ConditionTest {
  if ("equals" in condition) return "es"
  if ("empty" in condition) return condition.empty ? "vacio" : "lleno"
  return condition.zero ? "cero" : "no_cero"
}

export const conditionKey = (condition: SimpleCondition): string => {
  const [, source, path] = sourceOf(condition)
  return `${source}:${path}`
}

export const otherTarget = (condition: SimpleCondition): ConditionTarget => {
  const [, source, path] = sourceOf(condition)
  return { key: conditionKey(condition), source, path, label: OTHER_TARGET, kind: "text", options: [] }
}

const titleOf = (key: string, field: unknown): string => (isObject(field) && typeof field.titulo === "string" && field.titulo.trim() ? field.titulo.trim() : key)

function targetOf(path: string, label: string, field: unknown): ConditionTarget | null {
  const type = isObject(field) ? field[TYPE_KEY] : field
  const target = { key: `value:${path}`, source: "value" as const, path, label, options: [] }
  if (typeof type !== "string") return null
  if (TEXT_TYPES.includes(type)) return { ...target, kind: "text" }
  if (NUMBER_TYPES.includes(type)) return { ...target, kind: "number" }
  if (type === "sí/no") return { ...target, kind: "choice", options: YES_NO_CHOICES }
  if (type === "opciones" && isObject(field) && isObject(field.opciones)) {
    return { ...target, kind: "choice", options: Object.entries(field.opciones).map(([value, title]) => ({ value, label: typeof title === "string" && title.trim() ? title : value })) }
  }
  return null
}

function valueTargets(fields: JsonObject, prefix: string, lead: string, skip: string | null): ConditionTarget[] {
  return Object.entries(fields).flatMap(([key, field]) => {
    if (key === skip) return []
    const label = `${lead}${titleOf(key, field)}`
    if (isObject(field) && field[TYPE_KEY] === GROUP_TYPE && isObject(field.campos)) return valueTargets(field.campos, `${prefix}${key}.`, `${label} › `, null)
    const target = targetOf(`${prefix}${key}`, label, field)
    return target ? [target] : []
  })
}

export function conditionTargets(siblings: JsonObject, self: string, props: JsonObject = {}): ConditionTarget[] {
  const fixed = Object.entries(props).map(([key, field]): ConditionTarget => ({ key: `prop:${key}`, source: "prop", path: key, label: `${titleOf(key, field)}${PROP_SUFFIX}`, kind: "text", options: [] }))
  return [...valueTargets(siblings, "", "", self), ...fixed]
}

export function conditionTests(target: ConditionTarget, current: ConditionTest | null): ConditionTest[] {
  const zero = target.kind === "number" || current === "cero" || current === "no_cero"
  return zero ? ["es", "vacio", "lleno", "cero", "no_cero"] : ["es", "vacio", "lleno"]
}

export function conditionFor(target: ConditionTarget, test: ConditionTest, expected?: unknown): SimpleCondition {
  const source = { [target.source]: target.path }
  if (test === "vacio" || test === "lleno") return { ...source, empty: test === "vacio" } as SimpleCondition
  if (test === "cero" || test === "no_cero") return { ...source, zero: test === "cero" } as SimpleCondition
  if (target.kind === "choice") {
    const chosen = target.options.some((option) => option.value === expected) ? expected : (target.options[0]?.value ?? "")
    return { ...source, equals: chosen } as SimpleCondition
  }
  return { ...source, equals: typeof expected === "string" || typeof expected === "number" ? expected : "" } as SimpleCondition
}
