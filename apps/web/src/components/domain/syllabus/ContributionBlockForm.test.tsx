import { fireEvent, render, screen, within } from "@testing-library/react"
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
})
