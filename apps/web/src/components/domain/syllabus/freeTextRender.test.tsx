import { render } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { FreeTextContent } from "@/components/domain/syllabus/FreeTextContent"
import { freeTextPlain, renderFreeText, type RenderOptions } from "@/components/domain/syllabus/freeTextRender"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

const cell = (text: string, attrs: Record<string, unknown> = {}) => ({
  type: "tableCell",
  attrs: { colspan: 1, rowspan: 1, ...attrs },
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
})

describe("tablas del documento", () => {
  it("reparte las columnas según los anchos guardados en la primera fila", () => {
    const document = {
      type: "doc",
      content: [{ type: "table", content: [
        { type: "tableRow", content: [cell("Encabezado", { colspan: 3, colwidth: [20, 30, 50] })] },
        { type: "tableRow", content: [cell("A"), cell("B"), cell("C")] },
      ] }],
    }
    const { container } = render(<FreeTextContent value={document} />)
    const columns = [...container.querySelectorAll("col")]

    expect(columns.map((column) => column.getAttribute("style"))).toEqual(["width: 20%;", "width: 30%;", "width: 50%;"])
    expect(container.querySelector("table")!.getAttribute("style")).toContain("table-layout: fixed")
  })

  it("toma el ancho de cada columna de la primera celda que lo dice, aunque no esté combinada, como el Word", () => {
    const head = (text: string, width: number, rowspan = 1) => cell(text, { colwidth: [width], rowspan })
    const document = {
      type: "doc",
      content: [{ type: "table", content: [
        { type: "tableRow", content: [head("INDICADORES", 200), head("PONDERACIÓN", 150), head("", 50, 2)] },
        { type: "tableRow", content: [cell("A"), cell("B")] },
      ] }],
    }
    const { container } = render(<FreeTextContent value={document} />)

    expect([...container.querySelectorAll("col")].map((column) => column.getAttribute("style"))).toEqual(["width: 50%;", "width: 37.5%;", "width: 12.5%;"])
  })

  it("una celda con el texto en vertical se lee de abajo hacia arriba en el documento, y no en la pantalla de llenado", () => {
    const document = { type: "doc", content: [{ type: "table", content: [{ type: "tableRow", content: [cell("Semanas", { textOrientation: "vertical" }), cell("ACD")] }] }] }
    const vertical = (options?: RenderOptions) => render(<>{renderFreeText(document, options)}</>).container.querySelector("[data-text-orientation]")

    expect(vertical()?.getAttribute("style")).toContain("writing-mode: vertical-rl")
    expect(vertical()?.getAttribute("style")).toContain("transform: rotate(180deg)")
    expect(vertical()?.textContent).toBe("Semanas")
    expect(vertical({ screenText: true })).toBeNull()
  })

  it("deja las tablas sin anchos como estaban", () => {
    const document = { type: "doc", content: [{ type: "table", content: [{ type: "tableRow", content: [cell("A"), cell("B")] }] }] }
    const { container } = render(<FreeTextContent value={document} />)

    expect(container.querySelector("colgroup")).toBeNull()
  })

  it("un texto con saltos de línea, como una celda de tabla repetible con varios párrafos, se ve en varias líneas", () => {
    const document = { type: "doc", content: [{ type: "table", content: [{ type: "tableRow", content: [cell("Primera línea\nSegunda línea")] }] }] }
    const { container } = render(<FreeTextContent value={document} />)
    const paragraph = container.querySelector("td p")!

    expect(paragraph.querySelectorAll("br")).toHaveLength(1)
    expect(paragraph.textContent).toBe("Primera líneaSegunda línea")
  })
})


describe("semanas con «numerar»", () => {
  const numbered = (): TemplateDefinitionPayload => {
    const copy = structuredClone(definition) as unknown as TemplateDefinitionPayload
    type List = { items: { properties: Record<string, unknown> } }
    const weeks = ((copy.blocks.unidades!.value.units as unknown as List).items.properties.semanas as List).items
    const { contenidos, ...rest } = weeks.properties
    weeks.properties = { contenidos, semana: { type: "number", title: "Semanas", maximum: 52, multipleOf: 1, numbered: true }, ...rest }
    copy.blocks.unidades!.layout = JSON.parse(JSON.stringify(copy.blocks.unidades!.layout).replace('"counter":"semana"', '"value":"semana"')) as DocumentNode[]
    return copy
  }
  const week = (extra: Record<string, string> = {}) => ({ contenidos: "", acd_h: "", ape_h: "", aa_h: "", acd: "", ape: "", aa: "", evaluacion: "", ...extra })
  const units = (semanas: Array<Record<string, string>>): DocumentNode => ({ type: "doc", content: [{ type: "documentBlock", attrs: { kind: "unidades", props: {}, value: { units: [{ nombre: "", resultado: "", semanas }] } } }] })

  it("una tabla de unidades con solo los números de semana sigue vacía para el docente", () => {
    setTemplateRuntime(numbered(), {})
    expect(freeTextPlain(units([week({ semana: "1" }), week({ semana: "2" })])).trim()).toBe("")
    expect(freeTextPlain(units([week({ semana: "1", contenidos: "Tema" })])).trim()).toBe("Tema")
  })

  it("la vista de solo lectura muestra el número sugerido donde el campo guardado no lo trae", () => {
    setTemplateRuntime(numbered(), {})
    const { container } = render(<FreeTextContent value={units([week({ contenidos: "A" }), week({ contenidos: "B", semana: "" }), week({ contenidos: "C" })])} />)
    const rows = [...container.querySelectorAll("tr")].filter((row) => ["A", "B", "C"].includes(row.children[0]?.textContent ?? ""))
    expect(rows.map((row) => row.children[1]!.textContent)).toEqual(["1", "", "2"])
  })
})
