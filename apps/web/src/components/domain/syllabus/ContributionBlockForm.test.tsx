import { fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ComponentProps } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { FieldResponseEditor } from "@/components/domain/syllabus/FieldResponseEditor"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import type { BlockDefinition, TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import definition from "@silabos/shared/test/fixtures/template-definition.json"
import { flush } from "@/test/render"

const text = (title: string) => ({ type: "string", title, maxLength: 1000, multiline: true })
const contribution: BlockDefinition = {
  label: "Relación con el perfil de egreso",
  props: {},
  value: {
    filas: {
      type: "array",
      title: "resultado",
      minItems: 1,
      maxItems: 100,
      initial: 1,
      items: {
        type: "object",
        properties: {
          resultado: text("Resultados de aprendizaje de la asignatura"),
          nivel: {
            type: "string",
            title: "Nivel de contribución",
            oneOf: [
              { const: "alta", title: "ALTA (A)" },
              { const: "media", title: "MEDIA (M)" },
              { const: "baja", title: "BAJA (B)" },
            ],
          },
          perfil: text("Resultados de aprendizaje que aportan al perfil de egreso de la carrera"),
        },
      },
    },
  },
  rules: [],
  layout: [],
} as unknown as BlockDefinition

type Row = { resultado: string; nivel: string | null; perfil: string }
const block = (rows: Row[]): DocumentNode => ({ type: "doc", content: [{ type: "documentBlock", attrs: { kind: "contribucion_perfil", props: {}, value: { filas: rows } } }] })
const rows: Row[] = [
  { resultado: "Analiza datos", nivel: "media", perfil: "Aplicar teorías" },
  { resultado: "Diseña modelos", nivel: null, perfil: "Integrar conocimientos" },
]

type Props = Omit<ComponentProps<typeof FieldResponseEditor>, "onValueChange">

const mount = (props: Props) => {
  const onValueChange = vi.fn()
  const view = render(<FieldResponseEditor {...props} onValueChange={onValueChange} />)
  return { ...view, last: (): Row[] => ((onValueChange.mock.calls.at(-1)![0] as DocumentNode).content![0]!.attrs!.value as { filas: Row[] }).filas }
}

const head = (text: string, colspan = 1, rowspan = 1): DocumentNode => ({ type: "tableHeader", attrs: { colspan, rowspan }, content: [{ type: "paragraph", content: [{ type: "text", text }] }] })
const slot = (attrs: Record<string, string>): DocumentNode => ({ type: "tableCell", attrs: { colspan: 1, rowspan: 1 }, content: [{ type: "paragraph", content: [{ type: "slot", attrs }] }] })
const designed = {
  ...contribution,
  layout: [
    {
      type: "table",
      content: [
        { type: "tableRow", content: [head("Resultados de aprendizaje de la asignatura", 1, 2), head("Nivel de contribución (resultados de aprendizaje del perfil de egreso de la carrera)", 3), head("Resultados de aprendizaje que aportan al perfil de egreso de la carrera", 1, 2)] },
        { type: "tableRow", content: [head("ALTA (A)"), head("MEDIA (M)"), head("BAJA (B)")] },
        {
          type: "tableRow",
          attrs: { repeat: { value: "filas" } },
          content: [slot({ value: "resultado" }), slot({ value: "nivel", option: "alta" }), slot({ value: "nivel", option: "media" }), slot({ value: "nivel", option: "baja" }), slot({ value: "perfil" })],
        },
      ],
    },
  ],
} as unknown as BlockDefinition
const headRows = (container: Element) =>
  [...container.querySelectorAll("thead tr")].map((row) =>
    [...row.querySelectorAll("th")].filter((cell) => cell.textContent !== "Acciones").map((cell) => [cell.textContent, cell.colSpan, cell.rowSpan]),
  )

const level = (row: number) => screen.getByRole("radiogroup", { name: `Nivel de contribución, resultado ${row}` })

describe("el punto 9 se llena como formulario de la plantilla", () => {
  beforeEach(() => {
    const official = definition as unknown as TemplateDefinitionPayload
    setTemplateRuntime({ ...official, blocks: { ...official.blocks, contribucion_perfil: contribution } }, {})
  })

  const editors: Array<[string, Props]> = [
    ["el docente", { id: "campo", label: "Perfil", template: block([{ resultado: "", nivel: null, perfil: "" }]), value: block(rows) }],
    ["el docente que reescribe el campo", { id: "campo", label: "Perfil", rewrite: true, value: block(rows) }],
    ["Coordinación en el proyecto de carrera", { id: "campo", label: "Perfil", career: true, template: block([{ resultado: "", nivel: null, perfil: "" }]), value: block(rows) }],
  ]

  it.each(editors)("%s ve una tabla fuera del editor de texto, con un nivel a elegir por fila", async (_who, props) => {
    const { container } = mount(props)
    await flush()

    expect(container.querySelector(".free-text-editor")).toBeNull()
    expect(screen.getByRole("columnheader", { name: "Nivel de contribución" })).toBeTruthy()
    expect((screen.getByRole("textbox", { name: "Resultados de aprendizaje de la asignatura, resultado 1" }) as HTMLTextAreaElement).value).toBe("Analiza datos")
    expect(within(level(1)).getByRole("radio", { name: "MEDIA (M)" }).getAttribute("aria-checked")).toBe("true")
    for (const option of ["ALTA (A)", "MEDIA (M)", "BAJA (B)"]) expect(within(level(2)).getByRole("radio", { name: option }).getAttribute("aria-checked")).toBe("false")
  })

  it.each(editors)("%s elige un nivel y agrega una fila", async (_who, props) => {
    const { last } = mount(props)
    await flush()

    fireEvent.click(within(level(2)).getByRole("radio", { name: "ALTA (A)" }))
    expect(last()[1]).toEqual({ ...rows[1], nivel: "alta" })
    expect(last()[0]).toEqual(rows[0])

    fireEvent.click(screen.getByRole("button", { name: "Agregar resultado" }))
    expect(last()).toHaveLength(3)
  })

  it("la tabla del formulario toma los encabezados y las columnas del diseño de la plantilla", async () => {
    const official = definition as unknown as TemplateDefinitionPayload
    setTemplateRuntime({ ...official, blocks: { ...official.blocks, contribucion_perfil: designed } }, {})
    const { container, last } = mount(editors[0]![1])
    await flush()

    expect(headRows(container)).toEqual([
      [
        ["Resultados de aprendizaje de la asignatura", 1, 2],
        ["Nivel de contribución (resultados de aprendizaje del perfil de egreso de la carrera)", 3, 1],
        ["Resultados de aprendizaje que aportan al perfil de egreso de la carrera", 1, 2],
      ],
      [
        ["ALTA (A)", 1, 1],
        ["MEDIA (M)", 1, 1],
        ["BAJA (B)", 1, 1],
      ],
    ])
    expect(container.querySelector('[role="radiogroup"]')).toBeNull()
    const cells = [...container.querySelector("tbody tr")!.children]
    expect(cells).toHaveLength(6)
    expect(cells[0]!.querySelector("textarea")!.getAttribute("aria-label")).toBe("Resultados de aprendizaje de la asignatura, resultado 1")
    expect(cells.slice(1, 4).map((cell) => cell.querySelector("button")!.getAttribute("aria-label"))).toEqual(["ALTA (A), resultado 1", "MEDIA (M), resultado 1", "BAJA (B), resultado 1"])
    expect(cells.slice(1, 4).every((cell) => cell.hasAttribute("data-editable-cell"))).toBe(true)
    expect(cells.slice(1, 4).map((cell) => cell.textContent)).toEqual(["", "X", ""])
    expect(cells[4]!.querySelector("textarea")!.getAttribute("aria-label")).toBe("Resultados de aprendizaje que aportan al perfil de egreso de la carrera, resultado 1")

    const low = screen.getByRole("button", { name: "BAJA (B), resultado 1" })
    expect(low.getAttribute("aria-pressed")).toBe("false")
    fireEvent.click(low)
    expect(last()[0]).toEqual({ ...rows[0], nivel: "baja" })
    expect(last()[1]).toEqual(rows[1])
  })

  it("al pulsar la casilla marcada se borra el nivel, y la marca sale solo en la elegida", async () => {
    const official = definition as unknown as TemplateDefinitionPayload
    const marked = JSON.parse(JSON.stringify(designed).replace('"option":"baja"', '"option":"baja","mark":"✓"')) as BlockDefinition
    setTemplateRuntime({ ...official, blocks: { ...official.blocks, contribucion_perfil: marked } }, {})
    const { last } = mount({ id: "campo", label: "Perfil", template: block([{ resultado: "", nivel: null, perfil: "" }]), value: block([{ ...rows[0]!, nivel: "baja" }]) })
    await flush()

    const low = screen.getByRole("button", { name: "BAJA (B), resultado 1" })
    expect(low.getAttribute("aria-pressed")).toBe("true")
    expect(low.textContent).toBe("✓")
    expect(screen.getByRole("button", { name: "ALTA (A), resultado 1" }).textContent).toBe("")
    fireEvent.click(low)
    expect(last()[0]).toEqual({ ...rows[0], nivel: null })
  })

  describe("con «mostrar_como: círculo» el nivel se elige con un círculo por opción", () => {
    const circled = JSON.parse(JSON.stringify(designed).replace('"title":"Nivel de contribución",', '"title":"Nivel de contribución","display":"círculo",')) as BlockDefinition
    const radio = (name: string) => screen.getByRole("radio", { name })
    const levels = (row: number) => ["ALTA (A)", "MEDIA (M)", "BAJA (B)"].map((option) => radio(`${option}, resultado ${row}`))

    beforeEach(() => {
      const official = definition as unknown as TemplateDefinitionPayload
      setTemplateRuntime({ ...official, blocks: { ...official.blocks, contribucion_perfil: circled } }, {})
    })

    it("muestra un círculo por celda, lleno solo en el nivel elegido de cada fila, sin la marca", async () => {
      const { container } = mount(editors[0]![1])
      await flush()

      expect(levels(1).map((level) => level.getAttribute("aria-checked"))).toEqual(["false", "true", "false"])
      expect(levels(2).map((level) => level.getAttribute("aria-checked"))).toEqual(["false", "false", "false"])
      const cells = [...container.querySelector("tbody tr")!.children].slice(1, 4)
      expect(cells.every((cell) => cell.hasAttribute("data-editable-cell"))).toBe(true)
      expect(cells.map((cell) => cell.textContent)).toEqual(["", "", ""])
      expect(cells.map((cell) => cell.querySelectorAll('[data-slot="radio-circle"]').length)).toEqual([1, 1, 1])
      expect(container.querySelector('[aria-pressed]')).toBeNull()
    })

    it("deja una sola parada de tabulación por fila: el nivel elegido o, sin elegir, el primero", async () => {
      mount(editors[0]![1])
      await flush()

      expect(levels(1).map((level) => level.tabIndex)).toEqual([-1, 0, -1])
      expect(levels(2).map((level) => level.tabIndex)).toEqual([0, -1, -1])
    })

    it("con las flechas elige el nivel siguiente o el anterior de la misma fila, y vuelve al otro extremo", async () => {
      const { last } = mount(editors[0]![1])
      await flush()

      fireEvent.keyDown(radio("MEDIA (M), resultado 1"), { key: "ArrowRight" })
      expect(last()[0]).toEqual({ ...rows[0], nivel: "baja" })
      expect(document.activeElement).toBe(radio("BAJA (B), resultado 1"))
      fireEvent.keyDown(radio("BAJA (B), resultado 1"), { key: "ArrowDown" })
      expect(last()[0]).toEqual({ ...rows[0], nivel: "alta" })
      expect(document.activeElement).toBe(radio("ALTA (A), resultado 1"))
      fireEvent.keyDown(radio("ALTA (A), resultado 1"), { key: "ArrowLeft" })
      expect(last()[0]).toEqual({ ...rows[0], nivel: "baja" })
      fireEvent.keyDown(radio("BAJA (B), resultado 1"), { key: "ArrowUp" })
      expect(last()[0]).toEqual({ ...rows[0], nivel: "media" })
      expect(last()[1]).toEqual(rows[1])
    })

    it("elige con un clic o con la barra espaciadora, y al pulsar el elegido sigue elegido", async () => {
      const user = userEvent.setup()
      const { last } = mount(editors[0]![1])
      await flush()

      await user.click(radio("ALTA (A), resultado 2"))
      expect(last()[1]).toEqual({ ...rows[1], nivel: "alta" })
      radio("BAJA (B), resultado 1").focus()
      await user.keyboard(" ")
      expect(last()[0]).toEqual({ ...rows[0], nivel: "baja" })
      await user.click(radio("MEDIA (M), resultado 1"))
      expect(last()[0]).toEqual({ ...rows[0], nivel: "baja" })
      expect(radio("MEDIA (M), resultado 1").getAttribute("aria-checked")).toBe("true")
    })

    it("con el formulario bloqueado los círculos no se pulsan", async () => {
      mount({ ...editors[0]![1], disabled: true })
      await flush()

      expect(levels(1).every((level) => (level as HTMLButtonElement).disabled)).toBe(true)
    })
  })

  it("en el encabezado de varias filas solo la celda que llega al borde derecho queda sin línea a la derecha", async () => {
    const official = definition as unknown as TemplateDefinitionPayload
    setTemplateRuntime({ ...official, blocks: { ...official.blocks, contribucion_perfil: designed } }, {})
    const { container } = mount(editors[0]![1])
    await flush()

    const ends = [...container.querySelectorAll("thead th[data-row-end]")].map((cell) => cell.textContent)
    expect(ends).toEqual(["Acciones"])
    const lower = [...container.querySelectorAll("thead tr")][1]!
    expect(lower.lastElementChild?.textContent).toBe("BAJA (B)")
    expect(lower.lastElementChild?.hasAttribute("data-row-end")).toBe(false)
  })

  it("una tabla sin fila repetida en el diseño conserva los encabezados de sus campos", async () => {
    const { container } = mount(editors[0]![1])
    await flush()

    expect(headRows(container)).toEqual([
      [
        ["Resultados de aprendizaje de la asignatura", 1, 1],
        ["Nivel de contribución", 1, 1],
        ["Resultados de aprendizaje que aportan al perfil de egreso de la carrera", 1, 1],
      ],
    ])
    expect(screen.getByRole("button", { name: "Quitar resultado 1" })).toBeTruthy()
  })

  it("con el formulario bloqueado las casillas no se pulsan", async () => {
    const official = definition as unknown as TemplateDefinitionPayload
    setTemplateRuntime({ ...official, blocks: { ...official.blocks, contribucion_perfil: designed } }, {})
    mount({ ...editors[0]![1], disabled: true })
    await flush()

    expect((screen.getByRole("button", { name: "ALTA (A), resultado 1" }) as HTMLButtonElement).disabled).toBe(true)
  })
})
