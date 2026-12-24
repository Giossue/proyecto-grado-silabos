import { fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"
import { ResponseAnswer } from "@/components/domain/syllabus/ResponseAnswer"
import type { ResponseAttrs } from "@silabos/shared/lib/responseKinds"
import { flush } from "@/test/render"

const options = [{ const: "o1", title: "Clase magistral" }, { const: "o2", title: "Taller" }, { const: "o3", title: "Seminario" }]
const answer = (attrs: ResponseAttrs, disabled = false) => {
  const onValueChange = vi.fn()
  const view = render(<ResponseAnswer attrs={attrs} label="Técnica" disabled={disabled} onValueChange={onValueChange} />)
  const rerender = (next: ResponseAttrs) => view.rerender(<ResponseAnswer attrs={next} label="Técnica" disabled={disabled} onValueChange={onValueChange} />)

  return { ...view, onValueChange, rerender, last: (): unknown => onValueChange.mock.calls.at(-1)![0] }
}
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

  it("elegir una siempre se responde con una lista desplegable, también la que se guardó como «lista»", async () => {
    for (const display of [undefined, "lista", "desplegable"] as const) {
      const { container, last, unmount } = answer({ kind: "una", options, value: null, ...(display ? { display } : {}) })
      expect(container.querySelector("[data-response-dropdown]"), String(display)).not.toBeNull()
      expect(within(container).queryByRole("radiogroup")).toBeNull()
      const actor = userEvent.setup()
      await actor.click(screen.getByRole("combobox", { name: "Elegir en Técnica" }))
      await actor.click(await screen.findByRole("option", { name: "Taller" }))
      await flush()
      expect(last()).toBe("o2")
      unmount()
    }
    expect(within(answer({ kind: "una", options, value: "o3" }).container).getByRole("combobox", { name: "Elegir en Técnica" }).textContent).toBe("Seminario")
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
    expect(container.textContent).toContain("Sin opciones disponibles: solicítelas al coordinador")
    expect(within(container).queryByRole("combobox")).toBeNull()
    const many = answer({ kind: "varias", options: [], value: [] })
    expect(many.container.textContent).toContain("Sin opciones disponibles: solicítelas al coordinador")
    expect(checks(many.container)).toEqual([])
  })

  it("bloqueada no deja elegir ni quitar", () => {
    const { container } = answer({ kind: "varias", options, value: ["o1"] }, true)
    expect(checks(container).every((item) => item.disabled)).toBe(true)
    const one = answer({ kind: "una", options, value: "o1", required: false }, true)
    expect((within(one.container).getByRole("combobox") as HTMLButtonElement).disabled).toBe(true)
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

  it("elegir varias avisa cuántas elegir, no deja pasar del máximo y marca lo opcional", () => {
    const { container, last } = answer({ kind: "varias", options, value: ["o1", "o2"], minChoices: 1, maxChoices: 2, required: false })
    expect(container.querySelector("[data-response-help]")!.textContent).toBe("Elija de 1 a 2 opciones · Opcional")
    expect(checks(container).map((item) => item.disabled)).toEqual([false, false, true])
    fireEvent.click(within(container).getByRole("checkbox", { name: "Taller" }))
    expect(last()).toEqual(["o1"])
  })
})

