import { fireEvent, render } from "@testing-library/react"
import type { ComponentProps } from "react"
import { describe, expect, it, vi } from "vitest"
import { FieldResponseEditor } from "@/components/domain/syllabus/FieldResponseEditor"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import { nodesOfType, type DocumentNode } from "@silabos/shared/lib/templateDocument"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import definition from "@silabos/shared/test/fixtures/template-definition.json"
import { flush } from "@/test/render"

type Props = Omit<ComponentProps<typeof FieldResponseEditor>, "onValueChange">

const cellOf = (type: "tableCell" | "tableHeader", content: DocumentNode[] = []): DocumentNode => ({ type, attrs: { colspan: 1, rowspan: 1 }, content: [{ type: "paragraph", content }] })
const template = (slot: DocumentNode[] = []): DocumentNode => ({ type: "doc", content: [
  { type: "paragraph", content: [{ type: "text", text: "Estrategias de la asignatura" }] },
  { type: "paragraph", content: slot },
  { type: "table", content: [
    { type: "tableRow", content: [cellOf("tableHeader", [{ type: "text", text: "Técnica" }]), cellOf("tableHeader", [{ type: "text", text: "Horas" }])] },
    { type: "tableRow", content: [cellOf("tableCell"), cellOf("tableCell")] },
  ] },
] })
const mountWith = (props: Props) => {
  setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
  const onValueChange = vi.fn()
  const view = render(<FieldResponseEditor {...props} onValueChange={onValueChange} />)

  return {
    ...view,
    last: (): DocumentNode => onValueChange.mock.calls.at(-1)![0] as DocumentNode,
    update: (next: Partial<Props>) => view.rerender(<FieldResponseEditor {...props} {...next} onValueChange={onValueChange} />),
  }
}
const mountSetup = (source: DocumentNode, value: DocumentNode | null = null, disabled = false) => mountWith({ id: "campo", label: "Métodos", template: source, value, career: true, disabled })
describe("El coordinador edita el texto del campo Editable en el editor", () => {
  const editorReady = async (container: HTMLElement): Promise<void> => {
    await flush()
    await vi.waitFor(() => expect(container.querySelector('[aria-label="Negrita"]')).not.toBeNull())
  }
  const content = (container: HTMLElement): Element => container.querySelector(".free-text-editor__content")!

  it("el texto de la plantilla y los espacios salen en el editor, y la tabla se llena aparte como formulario", async () => {
    const { container } = mountSetup(template([{ type: "response", attrs: { kind: "una", options: [{ const: "o1", title: "Aula" }], value: null } }]))
    await editorReady(container)

    expect(content(container).textContent).toContain("Estrategias de la asignatura")
    expect(content(container).querySelector(".document-response")).not.toBeNull()
    expect(content(container).getAttribute("contenteditable")).toBe("true")
    for (const editor of container.querySelectorAll(".free-text-editor")) expect(editor.querySelector("table")).toBeNull()
    const table = container.querySelector('table[aria-label="Métodos"]')!
    expect(table.textContent).toContain("Técnica")
    expect(table.querySelectorAll("textarea")).toHaveLength(2)
    expect(container.querySelector("[data-template-response]")).toBeNull()
  })

  it("abre lo que la materia ya guardó, no lo que trae la plantilla", async () => {
    const stored: DocumentNode = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Estrategias propias de la carrera" }] }] }
    const { container } = mountSetup(template(), stored)
    await editorReady(container)

    expect(content(container).textContent).toContain("Estrategias propias de la carrera")
    expect(content(container).textContent).not.toContain("Estrategias de la asignatura")
  })

  it("no ofrece «Configurar campo»: Coordinación escribe el texto y lo que puede hacer el docente va aparte", async () => {
    const { container } = mountSetup(template())
    await editorReady(container)
    expect(container.querySelector('[role="toolbar"] button[aria-label="Configurar campo"]')).toBeNull()
    expect(content(container).getAttribute("contenteditable")).toBe("true")
  })

  it("bloqueado no deja escribir", async () => {
    const { container } = mountSetup(template(), null, true)
    await editorReady(container)
    expect(content(container).getAttribute("contenteditable")).toBe("false")
  })
})

describe("En el proyecto de carrera las tablas de filas fijas quedan protegidas", () => {
  const fixedRows = (): DocumentNode => {
    const source = template()
    const table = source.content![2]!
    return { ...source, content: [source.content![0]!, source.content![1]!, { ...table, content: [...table.content!, table.content![1]!] }] }
  }
  const mountTable = async () => {
    const view = mountSetup(fixedRows())
    await flush()
    await vi.waitFor(() => expect(view.container.querySelector('[aria-label="Negrita"]')).not.toBeNull())
    return view
  }

  it("la tabla no queda dentro del editor, así que sus herramientas no la alcanzan", async () => {
    const { container } = await mountTable()
    for (const editor of container.querySelectorAll(".free-text-editor__content")) {
      expect(nodesOfType((editor as unknown as { editor: import("@tiptap/core").Editor }).editor.getJSON() as DocumentNode, "table")).toHaveLength(0)
    }
  })

  it("deja escribir dentro de una celda y los encabezados quedan fijos", async () => {
    const { container, last } = await mountTable()
    expect(container.querySelector('textarea[aria-label^="Técnica"]')).not.toBeNull()
    expect(container.querySelector('th')!.textContent).toBe("Técnica")
    fireEvent.change(container.querySelector('textarea[aria-label="Técnica, fila 2"]')!, { target: { value: "Taller grupal" } })

    const table = nodesOfType(last(), "table")[0]!
    expect(nodesOfType(table, "text").map((node) => node.text)).toContain("Taller grupal")
    expect(table.content).toHaveLength(3)
  })

  it("no muestra herramientas que cambian la forma de la tabla", async () => {
    const { container } = await mountTable()
    const labels = [...container.querySelectorAll("button")].map((button) => button.getAttribute("aria-label") ?? button.textContent?.trim())

    for (const tool of ["Insertar tabla", "+ Fila", "− Fila", "+ Columna", "− Columna", "Combinar", "Separar", "Quitar tabla", "Agregar fila", "Quitar fila 1"]) expect(labels).not.toContain(tool)
  })
})

describe("El docente llena solo los espacios de un campo Carrera", () => {
  it("lo que respondió el coordinador sale fijo y el texto libre se escribe en un cuadro", () => {
    const source: DocumentNode = { type: "doc", content: [
      { type: "paragraph", content: [{ type: "text", text: "Modalidad: " }, { type: "response", attrs: { kind: "una", options: [{ const: "o1", title: "Presencial" }], value: "o1" } }] },
      { type: "paragraph", content: [{ type: "response", attrs: { kind: "texto", options: [], value: "" } }] },
    ] }
    const { container, last } = mountWith({ id: "campo", label: "Métodos", template: source, value: source })
    expect(container.textContent).toContain("Presencial")
    expect(container.querySelector('button[aria-label="Elegir en Métodos"]')).toBeNull()
    fireEvent.change(container.querySelector('textarea[aria-label="Métodos"]')!, { target: { value: "Lecturas" } })
    expect(last().content![1]!.content![0]!.attrs).toEqual({ kind: "texto", options: [], value: "Lecturas" })
  })
})
