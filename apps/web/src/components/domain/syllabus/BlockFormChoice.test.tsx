import { fireEvent, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { BlockForm } from "@/components/domain/syllabus/BlockForm"
import { ResponseAnswer } from "@/components/domain/syllabus/ResponseAnswer"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import type { BlockDefinition, TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import definition from "@silabos/shared/test/fixtures/template-definition.json"
import { renderWithProviders as render } from "@/test/render"

vi.mock("@/api/libraryCatalog", () => ({ searchLibraryCatalog: vi.fn() }))

const official = definition as unknown as TemplateDefinitionPayload
const disability = { disability: { answer: "si", type: "", description: "" } }
const yesNo = [{ const: "si", title: "Sí" }, { const: "no", title: "No" }]

const slot = (attrs: Record<string, string>) => ({ type: "tableCell", attrs: { colspan: 1, rowspan: 1 }, content: [{ type: "paragraph", content: [{ type: "slot", attrs }] }] })
const head = (text: string) => ({ type: "tableHeader", attrs: { colspan: 1, rowspan: 1 }, content: [{ type: "paragraph", content: [{ type: "text", text }] }] })
const marked = {
  label: "Relación con el perfil de egreso",
  props: {},
  value: {
    filas: {
      type: "array",
      title: "resultado",
      minItems: 1,
      maxItems: 10,
      initial: 1,
      items: { type: "object", properties: { nivel: { type: "string", title: "Nivel", oneOf: [{ const: "alta", title: "ALTA (A)" }, { const: "baja", title: "BAJA (B)" }] } } },
    },
  },
  rules: [],
  layout: [{ type: "table", content: [
    { type: "tableRow", content: [head("ALTA (A)"), head("BAJA (B)")] },
    { type: "tableRow", attrs: { repeat: { value: "filas" } }, content: [slot({ value: "nivel", option: "alta" }), slot({ value: "nivel", option: "baja" })] },
  ] }],
} as unknown as BlockDefinition

describe("«Elegir una» en los datos de una tabla del formulario del docente", () => {
  beforeEach(() => setTemplateRuntime(official, {}))

  it("Sí/no usa el mismo control que «Lista» y solo se quita cuando no es obligatorio", () => {
    const onValueChange = vi.fn()
    const optional = render(<BlockForm id="campo" kind="identificacion" blockProps={{}} value={disability} onValueChange={onValueChange} />)
    const list = render(<ResponseAnswer attrs={{ kind: "una", options: yesNo, value: "si" }} label="Respuesta" onValueChange={vi.fn()} />)
    const group = within(optional.container).getByRole("radiogroup", { name: "Estudiantes con discapacidad" })
    expect(within(group).getByRole("radio", { name: "Sí" }).className).toBe(within(list.container).getByRole("radio", { name: "Sí" }).className)

    const clear = within(optional.container).getByRole("button", { name: /Quitar elección/ })
    expect(clear.textContent).toBe("Quitar elección")
    expect(clear.querySelector("svg")).not.toBeNull()
    fireEvent.click(clear)
    expect(onValueChange.mock.calls.at(-1)![0]).toMatchObject({ disability: { answer: null } })
    optional.unmount()
    list.unmount()

    const required = render(<BlockForm id="campo" kind="identificacion" blockProps={{}} value={disability} required onValueChange={vi.fn()} />)
    expect(within(required.container).getByRole("radiogroup", { name: "Estudiantes con discapacidad" })).toBeTruthy()
    expect(within(required.container).queryByRole("button", { name: /Quitar elección/ })).toBeNull()
  })

  it("las celdas «Opción con marca» siguen con su marca, que se quita pulsándola, sin «Quitar elección»", () => {
    setTemplateRuntime({ ...official, blocks: { ...official.blocks, contribucion_perfil: marked } }, {})
    const onValueChange = vi.fn()
    const { container } = render(<BlockForm id="campo" kind="contribucion_perfil" blockProps={{}} value={{ filas: [{ nivel: "baja" }] }} onValueChange={onValueChange} />)

    const low = within(container).getByRole("button", { name: "BAJA (B), resultado 1" })
    expect(low.getAttribute("aria-pressed")).toBe("true")
    expect(low.textContent).toBe("X")
    expect(within(container).queryByRole("button", { name: /Quitar elección/ })).toBeNull()
    fireEvent.click(low)
    expect(onValueChange.mock.calls.at(-1)![0]).toEqual({ filas: [{ nivel: null }] })
  })
})
