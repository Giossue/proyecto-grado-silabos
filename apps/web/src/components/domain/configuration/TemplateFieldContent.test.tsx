import { render } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import type { TemplateField } from "@/api/template"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import type { BlockDefinition, TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import definition from "@silabos/shared/test/fixtures/template-definition.json"
import { TemplateFieldContent } from "./TemplateFieldContent"

const field: TemplateField = {
  id: "f1", key: "carrera", label: "Carrera", quien_llena: "institucional",
  content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Carrera de " }, { type: "variable", attrs: { id: "nombre_carrera" } }] }] },
}
const variables = [{ key: "nombre_carrera", label: "Nombre de la carrera", sample: "Software" }]
const body = (container: HTMLElement): string => container.querySelector("[data-field-body]")!.textContent ?? ""

describe("TemplateFieldContent", () => {
  it("en la vista deja vacíos los datos del sistema, sin valores de muestra", () => {
    const { container } = render(<TemplateFieldContent field={field} variables={variables} preview />)

    expect(body(container).trim()).toBe("Carrera de")
    expect(container.textContent).not.toContain("Software")
  })

  it("en la vista marca el espacio de cada firma, en vez de «Sin contenido»", () => {
    const signature: TemplateField = {
      id: "f2", key: "verificacion_bibliografia", label: "", quien_llena: "institucional",
      content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "variable", attrs: { id: "firma_bibliotecario" } }] }] },
    }

    const { container } = render(<TemplateFieldContent field={signature} variables={[{ key: "firma_bibliotecario", label: "Firma de biblioteca", sample: "" }]} preview />)

    expect(body(container).trim()).toBe("(Espacio para firma de biblioteca)")
    expect(container.textContent).not.toContain("Sin contenido")
  })

  it("al editar nombra cada dato del sistema", () => {
    const { container } = render(<TemplateFieldContent field={field} variables={variables} />)

    expect(body(container)).toContain("Carrera de Nombre de la carrera")
  })

  it("en la vista de la plantilla muestra una sola tabla repetida con la nota de la plantilla", () => {
    const note = "(Se implementarán tantos cuadros como unidades tenga la asignatura)"
    const units: BlockDefinition = {
      label: "Unidades",
      props: {},
      rules: [],
      value: { unidades: { type: "array", minItems: 1, maxItems: 8, initial: 1, items: { type: "object", properties: { nombre: { type: "string", maxLength: 100, multiline: false } } } } },
      layout: [{ type: "group", attrs: { repeat: { value: "unidades", note } }, content: [{ type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", attrs: { colspan: 1, rowspan: 1 }, content: [{ type: "paragraph", content: [{ type: "slot", attrs: { value: "nombre" } }] }] }] }] }] }],
    }
    setTemplateRuntime({ ...(definition as unknown as TemplateDefinitionPayload), blocks: { unidades_vista: units } }, {})
    const block: TemplateField = {
      id: "f3", key: "unidades", label: "Unidades", quien_llena: "carrera",
      content: { type: "doc", content: [{ type: "documentBlock", attrs: { kind: "unidades_vista", props: {}, value: { unidades: [{ nombre: "Uno" }, { nombre: "Dos" }, { nombre: "Tres" }] } } }] },
    }

    const { container } = render(<TemplateFieldContent field={block} preview />)

    expect(container.querySelectorAll("table")).toHaveLength(1)
    expect(body(container)).toContain("Uno")
    expect(body(container)).not.toContain("Dos")
    expect(body(container)).toContain(note)
  })

  it("en la vista del documento no muestra el nombre de un campo marcado así, y al editar sí", () => {
    const hidden: TemplateField = { ...field, label_in_document: false }

    expect(render(<TemplateFieldContent field={hidden} variables={variables} preview />).container.querySelector("[data-field-label]")).toBeNull()
    expect(render(<TemplateFieldContent field={hidden} variables={variables} />).container.querySelector("[data-field-label]")?.textContent).toContain("Carrera")
  })
})
