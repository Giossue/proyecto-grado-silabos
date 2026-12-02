import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it } from "vitest"
import { BlockForm } from "@/components/domain/syllabus/BlockForm"
import { DocumentBlockContent } from "@/components/domain/syllabus/DocumentBlockContent"
import { FreeTextContent } from "@/components/domain/syllabus/FreeTextContent"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import type { BlockDefinition, TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

const NOTE = "(Se implementarán tantos cuadros como unidades tenga la asignatura)"
const units: BlockDefinition = {
  label: "Unidades",
  props: {},
  rules: [],
  value: {
    unidades: {
      type: "array",
      title: "unidad",
      minItems: 1,
      maxItems: 8,
      initial: 1,
      items: {
        type: "object",
        properties: {
          nombre: { type: "string", title: "Nombre de la unidad", maxLength: 100, multiline: false },
          semanas: {
            type: "array",
            title: "semana",
            minItems: 0,
            maxItems: 10,
            initial: 1,
            items: { type: "object", properties: { contenidos: { type: "string", title: "Contenidos temáticos", maxLength: 1000, multiline: true, help: "Tema(s):\nSubtemas" } } },
          },
        },
      },
    },
  },
  layout: [
    {
      type: "group",
      attrs: { repeat: { value: "unidades", note: NOTE } },
      content: [
        {
          type: "table",
          content: [
            {
              type: "tableRow",
              content: [
                { type: "tableHeader", attrs: { colspan: 1, rowspan: 1 }, content: [{ type: "paragraph", content: [{ type: "text", text: "Unidad", marks: [{ type: "textStyle", attrs: { color: "#365F91", fontSize: 7.5 } }] }] }] },
                { type: "tableCell", attrs: { colspan: 1, rowspan: 1 }, content: [{ type: "paragraph", content: [{ type: "slot", attrs: { value: "nombre" } }] }] },
              ],
            },
            { type: "tableRow", content: [{ type: "tableHeader", attrs: { colspan: 2, rowspan: 1 }, content: [{ type: "paragraph", content: [{ type: "text", text: "Contenidos temáticos" }] }] }] },
            { type: "tableRow", attrs: { repeat: { value: "semanas" } }, content: [{ type: "tableCell", attrs: { colspan: 2, rowspan: 1 }, content: [{ type: "paragraph", content: [{ type: "slot", attrs: { value: "contenidos" } }] }] }] },
          ],
        },
      ],
    },
  ],
}
const value = { unidades: [{ nombre: "Primera", semanas: [{ contenidos: "" }] }, { nombre: "Segunda", semanas: [{ contenidos: "Tema 2" }] }] }
const doc: DocumentNode = { type: "doc", content: [{ type: "documentBlock", attrs: { kind: "unidades_formato", props: {}, value } }] }

describe("formato de la plantilla", () => {
  beforeEach(() => setTemplateRuntime({ ...(definition as unknown as TemplateDefinitionPayload), blocks: { unidades_formato: units } }, {}))

  it("el sílabo imprime todas las unidades, sin la nota ni la ayuda, con el tamaño y el color de letra de la plantilla", () => {
    const { container } = render(<FreeTextContent value={doc} />)

    expect(container.querySelectorAll("table")).toHaveLength(2)
    expect(container.textContent).not.toContain(NOTE)
    expect(container.textContent).not.toContain("Subtemas")
    const header = screen.getAllByText("Unidad")[0]!
    expect(header.getAttribute("style")).toContain("font-size: 7.5pt")
    expect(header.getAttribute("style")).toContain("color: rgb(54, 95, 145)")
  })

  it("en la plantilla se ve una sola unidad con la nota y la ayuda donde no hay texto", () => {
    const { container } = render(<FreeTextContent value={doc} options={{ template: true }} />)

    expect(container.querySelectorAll("table")).toHaveLength(1)
    expect(container.textContent).toContain("Primera")
    expect(container.textContent).not.toContain("Segunda")
    expect(container.textContent).toContain(NOTE)
    expect(container.textContent).toContain("Tema(s):Subtemas")
  })

  it("en la hoja del editor de plantilla también se ve una sola unidad con la nota", () => {
    const { container } = render(<DocumentBlockContent kind="unidades_formato" blockProps={{}} value={value} mode="configure" />)

    expect(container.querySelectorAll("table")).toHaveLength(1)
    expect(container.textContent).toContain(NOTE)
  })

  it("al llenar en pantalla se ven todas las unidades con la letra de la pantalla", () => {
    const { container } = render(<DocumentBlockContent kind="unidades_formato" blockProps={{}} value={value} mode="fill" />)

    expect(container.querySelectorAll("table")).toHaveLength(2)
    expect(container.textContent).not.toContain(NOTE)
    expect(screen.getAllByText("Unidad")[0]!.getAttribute("style") ?? "").not.toContain("font-size")
    expect(screen.getAllByLabelText(/Contenidos temáticos/)[0]!.getAttribute("placeholder")).toBe("Tema(s):\nSubtemas")
  })

  it("el formulario del docente muestra la ayuda como texto de ejemplo, sin escribirla en el dato", () => {
    render(<BlockForm id="formato" kind="unidades_formato" blockProps={{}} value={value} />)

    const contents = screen.getAllByLabelText(/Contenidos temáticos/)
    expect(contents.length).toBeGreaterThan(0)
    expect(contents.map((input) => input.getAttribute("placeholder"))).toEqual(contents.map(() => "Tema(s):\nSubtemas"))
    expect((contents[0] as HTMLTextAreaElement).value).toBe("")
  })
})
