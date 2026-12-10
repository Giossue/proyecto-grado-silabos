// @vitest-environment node
import { describe, expect, it } from "vitest"
import { canonicalJson } from "../documents/canonicalJson"
import { officialDefinition } from "./officialTemplate"
import { phpShape, type PhpRecord } from "./phpValues"
import { decodeElements, encodeElements, notationNames } from "./templateNotation"
import { normalizeFieldDocument } from "./templateRuntime"

const asJson = (value: unknown): PhpRecord => JSON.parse(JSON.stringify(phpShape(value))) as PhpRecord
const definition = officialDefinition()

describe("the Spanish notation of a linear scale, a date and a time", () => {
  it("writes «escala», «fecha» and «hora» with «minimo», «maximo» and the labels, and reads them back the same", () => {
    const space = (attrs: PhpRecord): PhpRecord => ({ type: "paragraph", content: [{ type: "response", attrs: { options: [], ...attrs } }] })
    const document = normalizeFieldDocument(
      {
        type: "doc",
        content: [
          space({ kind: "escala", value: null, scaleMin: 0, scaleMax: 10, minLabel: "Nada", maxLabel: "Mucho" }),
          space({ kind: "escala", value: 3 }),
          space({ kind: "fecha", value: "2026-12-09", required: false }),
          space({ kind: "hora", value: "" }),
        ],
      },
      definition,
    )
    const written = asJson({ contenido: encodeElements(document.content as unknown[], notationNames([document])) }).contenido as PhpRecord[]
    expect(written.map((element) => (element.contenido as PhpRecord[])[0])).toEqual([
      { respuesta: "escala", minimo: 0, maximo: 10, etiqueta_minimo: "Nada", etiqueta_maximo: "Mucho" },
      { respuesta: "escala", valor: 3 },
      { respuesta: "fecha", valor: "2026-12-09", obligatoria: false },
      { respuesta: "hora" },
    ])
    expect(Object.keys((written[0].contenido as PhpRecord[])[0])).toEqual(["respuesta", "minimo", "maximo", "etiqueta_minimo", "etiqueta_maximo"])
    const back = normalizeFieldDocument({ type: "doc", content: decodeElements(written, "contenido") }, definition)
    expect(canonicalJson(back)).toBe(canonicalJson(document))
  })
})

describe("the Spanish notation of a short answer and a number", () => {
  it("writes «una_linea» and «con_decimales» after the scale keys, and reads them back the same", () => {
    const space = (attrs: PhpRecord): PhpRecord => ({ type: "paragraph", content: [{ type: "response", attrs: { options: [], ...attrs } }] })
    const document = normalizeFieldDocument(
      {
        type: "doc",
        content: [
          space({ kind: "texto", value: "", singleLine: true, required: false }),
          space({ kind: "numero", value: 12.5, decimals: true }),
          space({ kind: "numero", value: null }),
          space({ kind: "texto", value: "", format: false }),
        ],
      },
      definition,
    )
    const written = asJson({ contenido: encodeElements(document.content as unknown[], notationNames([document])) }).contenido as PhpRecord[]
    expect(written.map((element) => (element.contenido as PhpRecord[])[0])).toEqual([
      { respuesta: "texto", obligatoria: false, una_linea: true },
      { respuesta: "numero", valor: 12.5, con_decimales: true },
      { respuesta: "numero" },
      { respuesta: "texto", con_formato: false },
    ])
    const back = normalizeFieldDocument({ type: "doc", content: decodeElements(written, "contenido") }, definition)
    expect(canonicalJson(back)).toBe(canonicalJson(document))
  })
})
