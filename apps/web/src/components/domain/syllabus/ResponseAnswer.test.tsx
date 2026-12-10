import { fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { FieldResponseEditor } from "@/components/domain/syllabus/FieldResponseEditor"
import { ResponseAnswer } from "@/components/domain/syllabus/ResponseAnswer"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import { responseEmpty } from "@/lib/fieldResponses"
import type { ResponseAttrs } from "@silabos/shared/lib/responseKinds"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import definition from "@silabos/shared/test/fixtures/template-definition.json"
import { flush } from "@/test/render"

const options = [{ const: "o1", title: "Clase magistral" }, { const: "o2", title: "Taller" }, { const: "o3", title: "Seminario" }]
const answer = (attrs: ResponseAttrs, disabled = false) => {
  const onValueChange = vi.fn()
  const view = render(<ResponseAnswer attrs={attrs} label="Técnica" disabled={disabled} onValueChange={onValueChange} />)
  const rerender = (next: ResponseAttrs) => view.rerender(<ResponseAnswer attrs={next} label="Técnica" disabled={disabled} onValueChange={onValueChange} />)

  return { ...view, onValueChange, rerender, last: (): unknown => onValueChange.mock.calls.at(-1)![0] }
}
const response = (kind: string, value: unknown, list = options): DocumentNode => ({ type: "response", attrs: { kind, options: kind === "texto" ? [] : list, value: value as never } })
const cellOf = (type: "tableCell" | "tableHeader", content: DocumentNode[]): DocumentNode => ({ type, attrs: { colspan: 1, rowspan: 1 }, content: [{ type: "paragraph", content }] })
const template: DocumentNode = { type: "doc", content: [
  { type: "paragraph", content: [{ type: "text", text: "Horas de tutoría: " }, response("texto", "")] },
  { type: "table", content: [
    { type: "tableRow", content: [cellOf("tableHeader", [{ type: "text", text: "Técnica" }]), cellOf("tableHeader", [{ type: "text", text: "Detalle" }])] },
    { type: "tableRow", content: [cellOf("tableCell", [response("una", null)]), cellOf("tableCell", [])] },
  ] },
] }
const checks = (container: HTMLElement): Array<{ name: string; checked: string | null; disabled: boolean }> =>
  within(container).queryAllByRole("checkbox").map((item) => ({ name: container.querySelector(`label[for="${item.id}"]`)!.textContent!, checked: item.getAttribute("aria-checked"), disabled: (item as HTMLButtonElement).disabled }))

const scrollIntoView = Element.prototype.scrollIntoView
beforeAll(() => { Element.prototype.scrollIntoView = vi.fn() })
afterAll(() => { Element.prototype.scrollIntoView = scrollIntoView })

describe("Responder un tipo de respuesta", () => {
  it("un texto libre se escribe en un cuadro, con saltos de línea", () => {
    const { container, last } = answer({ kind: "texto", options: [], value: "" })
    expect(container.querySelector("input")).toBeNull()
    fireEvent.change(container.querySelector('textarea[aria-label="Técnica"]')!, { target: { value: "Primera línea\nSegunda línea" } })
    expect(last()).toBe("Primera línea\nSegunda línea")
  })

  it("«Lista» muestra las opciones a la vista, con el mismo control de elegir que los datos de las tablas", () => {
    const { container, last, rerender } = answer({ kind: "una", options, value: null })
    expect(container.querySelector("input")).toBeNull()
    expect(container.querySelector("textarea")).toBeNull()
    expect(container.querySelector('button[aria-label="Elegir en Técnica"]')).toBeNull()
    const group = within(container).getByRole("radiogroup", { name: "Técnica" })
    expect(within(group).getAllByRole("radio").map((item) => [item.textContent, item.getAttribute("aria-checked")])).toEqual([
      ["Clase magistral", "false"],
      ["Taller", "false"],
      ["Seminario", "false"],
    ])
    expect(within(group).getAllByRole("radio").every((item) => item.getAttribute("data-slot") === "radio-group-item")).toBe(true)

    fireEvent.click(within(group).getByRole("radio", { name: "Seminario" }))
    expect(last()).toBe("o3")
    rerender({ kind: "una", options, value: "o3" })
    expect(within(container).getByRole("radio", { name: "Seminario" }).getAttribute("aria-checked")).toBe("true")
  })

  it("una elección opcional se quita con «Quitar elección»; una obligatoria no se puede quitar", async () => {
    const optional = answer({ kind: "una", options, value: "o1", required: false })
    const clear = within(optional.container).getByRole("button", { name: /Quitar elección/ })
    expect(clear.textContent).toBe("Quitar elección")
    expect(clear.querySelector("svg")).not.toBeNull()
    fireEvent.click(clear)
    expect(optional.last()).toBeNull()

    optional.rerender({ kind: "una", options, value: null, required: false })
    expect(within(optional.container).queryByRole("button", { name: /Quitar elección/ })).toBeNull()

    const required = answer({ kind: "una", options, value: "o1" })
    expect(within(required.container).queryByRole("button", { name: /Quitar/ })).toBeNull()

    const dropdown = answer({ kind: "una", options, value: "o2", required: false, display: "desplegable" })
    fireEvent.click(within(dropdown.container).getByRole("button", { name: /Quitar elección/ }))
    expect(dropdown.last()).toBeNull()
    expect(within(answer({ kind: "una", options, value: "o2", display: "desplegable" }).container).queryByRole("button", { name: /Quitar/ })).toBeNull()
  })

  it("elegir varias muestra todas las opciones como casillas, una debajo de otra, y cada una se marca o se quita", () => {
    const { container, last, rerender } = answer({ kind: "varias", options, value: ["o2"] })
    const group = within(container).getByRole("group", { name: "Técnica" })
    expect(group).toHaveClass("flex-col")
    expect(checks(container).map((item) => [item.name, item.checked])).toEqual([["Clase magistral", "false"], ["Taller", "true"], ["Seminario", "false"]])
    expect(within(container).queryByRole("button")).toBeNull()

    fireEvent.click(within(container).getByRole("checkbox", { name: "Clase magistral" }))
    expect(last()).toEqual(["o1", "o2"])
    rerender({ kind: "varias", options, value: ["o1", "o2"] })
    fireEvent.click(within(container).getByText("Taller"))
    expect(last()).toEqual(["o1"])
  })

  it("elegir varias se puede dejar sin nada quitando la última marca", () => {
    const { container, last } = answer({ kind: "varias", options, value: ["o2"], required: false })
    fireEvent.click(within(container).getByRole("checkbox", { name: "Taller" }))
    expect(last()).toEqual([])
  })

  it("sin opciones escritas pide que el coordinador las escriba", () => {
    const { container } = answer({ kind: "una", options: [], value: null })
    expect(container.textContent).toContain("No hay opciones para elegir: pídalas al coordinador")
    expect(container.querySelector('[role="radio"]')).toBeNull()
    const many = answer({ kind: "varias", options: [], value: [] })
    expect(many.container.textContent).toContain("No hay opciones para elegir: pídalas al coordinador")
    expect(checks(many.container)).toEqual([])
  })

  it("bloqueada no deja elegir ni quitar", () => {
    const { container } = answer({ kind: "varias", options, value: ["o1"] }, true)
    expect(checks(container).every((item) => item.disabled)).toBe(true)
    const one = answer({ kind: "una", options, value: "o1", required: false }, true)
    expect(within(one.container).getAllByRole("radio").every((item) => (item as HTMLButtonElement).disabled)).toBe(true)
    expect((within(one.container).getByRole("button", { name: /Quitar elección/ }) as HTMLButtonElement).disabled).toBe(true)
  })
})

describe("Ajustes de la respuesta para el docente", () => {
  it("la ayuda se ve debajo y el texto admite hasta 3000 caracteres, aunque guarde un límite antiguo", () => {
    const { container } = answer({ kind: "texto", options: [], value: "", help: "Indique días y horas.", ...({ maxLength: 200 } as object) })
    expect(container.querySelector("[data-response-help]")!.textContent).toBe("Indique días y horas.")
    expect(container.querySelector('textarea[aria-label="Técnica"]')!.getAttribute("maxlength")).toBe("3000")
    expect(answer({ kind: "texto", options: [], value: "" }).container.querySelector("[data-response-help]")).toBeNull()
  })

  it("elegir una como desplegable se responde con una lista desplegable", async () => {
    const { container, last } = answer({ kind: "una", options, value: null, display: "desplegable" })
    expect(container.querySelector("[data-response-dropdown]")).not.toBeNull()
    expect(container.querySelector('button[aria-label="Elegir en Técnica"][aria-haspopup="dialog"]')).toBeNull()
    const actor = userEvent.setup()
    await actor.click(screen.getByRole("combobox", { name: "Elegir en Técnica" }))
    await actor.click(await screen.findByRole("option", { name: "Taller" }))
    await flush()
    expect(last()).toBe("o2")
    expect(answer({ kind: "una", options, value: null }).container.querySelector("[data-response-dropdown]")).toBeNull()
  })

  it("elegir varias avisa cuántas elegir, no deja pasar del máximo y marca lo opcional", () => {
    const { container, last } = answer({ kind: "varias", options, value: ["o1", "o2"], minChoices: 1, maxChoices: 2, required: false })
    expect(container.querySelector("[data-response-help]")!.textContent).toBe("Elija de 1 a 2 opciones · Opcional")
    expect(checks(container).map((item) => item.disabled)).toEqual([false, false, true])
    fireEvent.click(within(container).getByRole("checkbox", { name: "Taller" }))
    expect(last()).toEqual(["o1"])
  })
})

describe("El editor del docente con tipos de respuesta", () => {
  it("responde en el párrafo y en la celda sin poder escribir sobre la respuesta", async () => {
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
    const onValueChange = vi.fn()
    const { container, rerender } = render(<FieldResponseEditor id="campo" label="Estrategias" template={template} value={null} onValueChange={onValueChange} />)
    expect(container.textContent).toContain("Horas de tutoría:")
    expect(container.querySelector("input")).toBeNull()
    expect(container.querySelectorAll("textarea")).toHaveLength(2)

    fireEvent.change(container.querySelectorAll("textarea")[0]!, { target: { value: "8" } })
    let value = onValueChange.mock.calls.at(-1)![0] as DocumentNode
    expect(value.content![0]!.content![1]!.attrs!.value).toBe("8")
    rerender(<FieldResponseEditor id="campo" label="Estrategias" template={template} value={value} onValueChange={onValueChange} />)

    fireEvent.click(within(within(container).getByRole("radiogroup", { name: "Técnica, fila 1" })).getByRole("radio", { name: "Taller" }))
    await flush()
    value = onValueChange.mock.calls.at(-1)![0] as DocumentNode
    expect(value.content![1]!.content![1]!.content![0]!.content![0]!.content![0]).toEqual(response("una", "o2"))
    expect(value.content![0]!.content![1]!.attrs!.value).toBe("8")
    expect(responseEmpty(template, value)).toBe(false)
    expect(responseEmpty(template, template)).toBe(true)
  })

  it("una tabla con respuestas sigue creciendo por filas y cada fila nueva llega sin contestar", () => {
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
    const answered: DocumentNode = JSON.parse(JSON.stringify(template))
    answered.content![1]!.content![1]!.content![0]!.content![0]!.content![0]!.attrs!.value = "o1"
    const onValueChange = vi.fn()
    const { container } = render(<FieldResponseEditor id="campo" label="Estrategias" template={template} value={answered} onValueChange={onValueChange} />)

    fireEvent.click([...container.querySelectorAll("button")].find((item) => item.textContent === "Agregar fila")!)
    const value = onValueChange.mock.calls.at(-1)![0] as DocumentNode
    expect(value.content![1]!.content).toHaveLength(3)
    expect(value.content![1]!.content![1]!.content![0]!.content![0]!.content![0]!.attrs!.value).toBe("o1")
    expect(value.content![1]!.content![2]!.content![0]!.content![0]!.content![0]).toEqual(response("una", null))
  })
})
