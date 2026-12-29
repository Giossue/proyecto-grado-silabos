import { trimInput } from "./request"
import { storableText } from "./storableText"

export { storableText }

export type PhpArray = { [key: string]: PhpValue }
export type PhpValue = string | number | boolean | null | PhpArray

export function isPhpArray(value: unknown): value is PhpArray {
  return typeof value === "object" && value !== null
}

const UNTRIMMED = [
  "current_password",
  "password",
  "password_confirmation",
  "content",
  "content.*",
  "value",
  "value.*",
  "values.*",
  "values.*.*",
  "sections.*.fields.*.content",
  "sections.*.fields.*.content.*",
  "block_changes.*.layout.*.text",
  ...["sections", "secciones"].flatMap((sections) => ["fields", "campos"].flatMap((fields) => ["content", "contenido"].map((content) => `${sections}.*.${fields}.*.${content}.*.*`))),
  ...["blocks", "tablas"].map((blocks) => `${blocks}.*.diseño.*.*`),
].map((pattern) => pattern.split("*"))

/** `*` vale por cualquier texto. Busca cada trozo una sola vez, de izquierda a derecha: el nombre lo escribe quien envía. */
function matchesPattern([first, ...rest]: string[], key: string): boolean {
  if (rest.length === 0) return key === first
  const last = rest[rest.length - 1]!
  if (!key.startsWith(first!) || key.length < first!.length + last.length || !key.endsWith(last)) return false
  let from = first!.length
  for (const part of rest.slice(0, -1)) {
    const at = key.indexOf(part, from)
    if (at < 0) return false
    from = at + part.length
  }
  return from <= key.length - last.length
}

const VERBATIM = /^(block_code|variables|presets|contenidos_predefinidos)(\.|$)/u

const AS_SENT = /^(current_password|password|password_confirmation|token|signature)(\.|$)/u

export function cleanJson(value: unknown): unknown {
  if (typeof value === "string") return storableText(value)
  if (Array.isArray(value)) return value.map(cleanJson)
  if (typeof value !== "object" || value === null) return value
  return Object.fromEntries(Object.entries(value).map(([name, item]) => [storableText(name), cleanJson(item)]))
}

function cleanString(raw: string, key: string): string | null {
  const value = AS_SENT.test(key) ? raw : storableText(raw)
  if (VERBATIM.test(key)) return value
  const trimmed = UNTRIMMED.some((pattern) => matchesPattern(pattern, key)) ? value : trimInput(value)
  return trimmed === "" ? null : trimmed
}

function toPhp(value: unknown, key: string): PhpValue {
  const child = (name: string) => (key === "" ? name : `${key}.${name}`)
  if (typeof value === "string") return cleanString(value, key)
  if (typeof value === "number" || typeof value === "boolean" || value === null) return value
  if (Array.isArray(value)) return Object.fromEntries(value.map((item, index) => [String(index), toPhp(item, child(String(index)))]))
  if (typeof value === "object") return Object.fromEntries(Object.entries(value).map(([name, item]) => [storableText(name), item] as const).filter(([name]) => name !== "__proto__").map(([name, item]) => [name, toPhp(item, child(name))]))
  return null
}

export function isJsonRequest(request: Request): boolean {
  const type = request.headers.get("content-type") ?? ""
  return type.includes("/json") || type.includes("+json")
}

async function jsonBody(request: Request): Promise<PhpArray> {
  let decoded: unknown
  try {
    decoded = JSON.parse(await request.text())
  } catch {
    return {}
  }
  if (isPhpArray(decoded)) return toPhp(decoded, "") as PhpArray
  return decoded === null ? {} : { "0": toPhp(decoded, "0") }
}

/** El siguiente número de cada lista `nombre[]`, sin recorrerla otra vez con cada valor. */
class NextIndexes {
  private readonly highest = new Map<PhpArray, number>()

  note(target: PhpArray, key: string): void {
    if (/^(0|-?[1-9]\d*)$/.test(key)) this.highest.set(target, Math.max(-1, Number(key), this.highest.get(target) ?? -1))
  }

  next(target: PhpArray): string {
    return String((this.highest.get(target) ?? -1) + 1)
  }
}

/** Nombres que en JavaScript no son datos: escribir en ellos cambiaría todos los objetos del servidor. */
const RESERVED = new Set(["__proto__", "constructor", "prototype"])

/** Ningún campo del sistema tiene un nombre así de largo. */
const LONGEST_NAME = 1000

export function phpQuery(url: URL): PhpArray {
  const result: PhpArray = {}
  const indexes = new NextIndexes()
  for (const [sentName, rawValue] of url.searchParams) {
    if (sentName.length > LONGEST_NAME) continue
    const rawName = storableText(sentName)
    const value = cleanString(rawValue, rawName.replace(/\[([^\]]*)\]/g, ".$1"))
    const open = rawName.indexOf("[")
    const segments: string[] = []
    let base = rawName
    if (open > 0) {
      const rest = rawName.slice(open)
      const pattern = /\[([^\]]*)\]/gy
      let match: RegExpExecArray | null
      let consumed = 0
      while ((match = pattern.exec(rest)) !== null) {
        segments.push(match[1])
        consumed = pattern.lastIndex
      }
      if (segments.length > 0) base = rawName.slice(0, open)
      if (consumed === 0) segments.length = 0
    }
    base = base.replace(/[. ]/g, "_").replace(/\[/g, "_")
    if (base === "" || RESERVED.has(base) || segments.some((segment) => RESERVED.has(segment))) continue
    if (segments.length === 0) {
      result[base] = value
      continue
    }
    let target = result
    let key = base
    for (const segment of segments) {
      if (!isPhpArray(target[key])) {
        target[key] = {}
        indexes.note(target, key)
      }
      const next = target[key] as PhpArray
      key = segment === "" ? indexes.next(next) : segment
      target = next
    }
    target[key] = value
    indexes.note(target, key)
  }
  return result
}

export async function bodyInput(request: Request): Promise<PhpArray> {
  const query = phpQuery(new URL(request.url))
  const body = isJsonRequest(request) ? await jsonBody(request) : {}
  const merged: PhpArray = { ...body }
  for (const [key, value] of Object.entries(query)) if (!(key in merged)) merged[key] = value
  return merged
}

const FORM_METHODS = ["POST", "PUT", "PATCH", "DELETE"]

async function formBody(request: Request): Promise<PhpArray> {
  const type = (request.headers.get("content-type") ?? "").toLowerCase()
  if (type.startsWith("application/x-www-form-urlencoded") && FORM_METHODS.includes(request.method)) {
    return phpQuery(new URL(`http://localhost/?${await request.text()}`))
  }
  if (type.startsWith("multipart/form-data") && request.method === "POST") {
    const fields = new URLSearchParams()
    try {
      for (const [name, value] of await request.formData()) if (typeof value === "string") fields.append(name, value)
    } catch {
      return {}
    }
    return phpQuery(new URL(`http://localhost/?${fields.toString()}`))
  }
  return {}
}

export async function requestInput(request: Request): Promise<PhpArray> {
  if (isJsonRequest(request)) return bodyInput(request)
  const merged: PhpArray = { ...(await formBody(request)) }
  for (const [key, value] of Object.entries(phpQuery(new URL(request.url)))) if (!(key in merged)) merged[key] = value
  return merged
}

export function phpCount(value: PhpArray): number {
  return Object.keys(value).length
}

export function inputValue(input: PhpValue | undefined, path: string): PhpValue | undefined {
  let current: PhpValue | undefined = input
  for (const segment of path.split(".")) {
    if (!isPhpArray(current) || !Object.prototype.hasOwnProperty.call(current, segment)) return undefined
    current = current[segment]
  }
  return current
}
