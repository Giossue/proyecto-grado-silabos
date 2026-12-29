// @vitest-environment node
import { describe, expect, it } from "vitest"
import golden from "./__fixtures__/template-golden.json"
import { phpShape, type PhpRecord } from "./phpValues"
import {
  fieldDocumentIsEmpty,
  followTemplate,
  normalizeFieldDocument,
  openTemplate,
  pendingResponses,
  plainText,
  resolveDocument,
  responseTemplate,
  templateFor,
  TemplateValidationError,
  trustedDefinition,
  withoutOwnOptions,
  writable,
} from "./templateRuntime"
import { presentDefinition, variableCatalog } from "./templatePresentation"

const definition = trustedDefinition(golden.definition as unknown as PhpRecord)
const APPENDED_SLOT_FILLS = ["componentes_evaluacion", "conducta_etica", "verificacion_bibliografia", "firmas", "variables", "sin_espacios"]
const encode = (value: unknown) => JSON.stringify(phpShape(value))
const plain = (text: string) => JSON.stringify(JSON.parse(text))

function attempt(work: () => unknown): unknown {
  try {
    return { ok: work() }
  } catch (error) {
    if (error instanceof TemplateValidationError) return { errors: error.errors }
    throw error
  }
}

describe("un párrafo muy largo", () => {
  const written = (text: string) => attempt(() => normalizeFieldDocument({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] }, definition))

  it("dice que es demasiado largo y cuál es el máximo", () => {
    expect(JSON.stringify(written("ñ".repeat(20_001)))).toContain("Un párrafo es demasiado largo: el máximo es de 20 000 letras. Divídalo en varios párrafos.")
    expect(written("ñ".repeat(20_000))).toHaveProperty("ok")
    expect(JSON.stringify(written(""))).toContain("El texto del diseño no es válido.")
  })
})

describe("template runtime conformance with the Laravel classes", () => {
  it("presents the definition and the variable catalog byte for byte", () => {
    expect(encode(presentDefinition(definition))).toBe(plain(golden.presentation))
    expect(encode(variableCatalog(definition))).toBe(plain(golden.catalog))
  })

  it.each(golden.fields.map((field) => [field.key, field] as const))("normalizes, resolves and follows %s like PHP", (_, field) => {
    const normalized = normalizeFieldDocument(field.content, definition)
    const template = responseTemplate(normalized)
    const actual = {
      normalized: encode(normalized),
      template: encode(template),
      writable: encode(writable(field.content, definition)),
      open: encode(openTemplate(template)),
      pending: encode(pendingResponses(normalized)),
      plain: encode(plainText(normalized, definition)),
      resolved: encode(resolveDocument(normalized, golden.variables, definition)),
      template_for: encode(templateFor(field.content, field.stored, definition)),
      follow: encode(attempt(() => followTemplate(field.content, field.stored, definition))),
      without_own_options: encode(withoutOwnOptions(templateFor(field.content, field.stored, definition))),
    }
    const expected: Record<string, string> = Object.fromEntries(Object.entries(field.expected).filter(([key]) => !key.startsWith("template_of")).map(([key, text]) => [key, plain(text)]))
    if (APPENDED_SLOT_FILLS.includes(field.key)) {
      for (const key of ["template_for", "without_own_options"]) {
        delete expected[key]
        delete (actual as Record<string, string>)[key]
      }
      const followed = plainText(templateFor(field.content, field.stored, definition), definition)
      expect(followed.startsWith(plainText(normalized, definition))).toBe(true)
      expect(followed).toContain("Escrito por carrera")
    }
    expect(actual).toEqual(expected)
  })
})

describe("fieldDocumentIsEmpty", () => {
  const doc = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] })

  it("trims only the characters PHP's trim() removes", () => {
    expect(fieldDocumentIsEmpty(doc(" \t\n\r\0\u000b"), definition)).toBe(true)
    expect(fieldDocumentIsEmpty(doc("\u00a0"), definition)).toBe(false)
    expect(fieldDocumentIsEmpty(doc("\u2003\u3000\ufeff"), definition)).toBe(false)
    expect(fieldDocumentIsEmpty(doc("\u000c"), definition)).toBe(false)
  })

  it("treats a value that is not a document as empty", () => {
    expect(fieldDocumentIsEmpty("texto", definition)).toBe(true)
    expect(fieldDocumentIsEmpty(doc("Contenido"), definition)).toBe(false)
  })
})

describe("a «Texto libre» response with an old character limit", () => {
  const answered = (value: string): PhpRecord => ({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "texto", options: [], value, maxLength: 5 } }] }],
  })
  const answerOf = (document: PhpRecord) => ((document.content as PhpRecord[])[0].content as PhpRecord[])[0].attrs as PhpRecord

  it("loads an answer past the old limit and keeps one past the internal 3000 characters, which only saving and sending refuse", () => {
    expect(answerOf(normalizeFieldDocument(answered("Más de cinco caracteres"), definition)).value).toBe("Más de cinco caracteres")
    expect(answerOf(normalizeFieldDocument(answered("x".repeat(3000)), definition)).value).toHaveLength(3000)
    expect(answerOf(normalizeFieldDocument(answered("x".repeat(3001)), definition)).value).toHaveLength(3001)
  })
})

describe("«Con formato» en una respuesta «Texto libre»", () => {
  const space = (attrs: PhpRecord): PhpRecord => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { options: [], value: "", ...attrs } }] }] })
  const answerOf = (document: PhpRecord) => ((document.content as PhpRecord[])[0].content as PhpRecord[])[0].attrs as PhpRecord

  it("guarda el ajuste encendido y apagado", () => {
    expect(answerOf(normalizeFieldDocument(space({ kind: "texto", format: true }), definition)).format).toBe(true)
    expect(answerOf(normalizeFieldDocument(space({ kind: "texto", format: false }), definition)).format).toBe(false)
    expect(answerOf(normalizeFieldDocument(space({ kind: "texto" }), definition))).not.toHaveProperty("format")
  })

  it("rechaza un valor que no es sí o no, y el ajuste en una respuesta de elegir", () => {
    expect(attempt(() => normalizeFieldDocument(space({ kind: "texto", format: "sí" }), definition))).toMatchObject({ errors: { content: ["Indique si la respuesta lleva formato."] } })
    expect(attempt(() => normalizeFieldDocument(space({ kind: "una", value: null, format: true }), definition))).toMatchObject({ errors: { content: ["Una respuesta de elegir una no lleva esa opción."] } })
  })
})
