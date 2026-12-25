import { act, fireEvent, render, screen, within } from "@testing-library/react"
import { useState } from "react"
import { describe, expect, it, vi } from "vitest"
import { ResponseEntries } from "@/components/domain/syllabus/ResponseEntries"
import { ResponseAnswer } from "@/components/domain/syllabus/ResponseAnswer"
import { toast } from "@/lib/toast"
import type { ResponseAttrs } from "@silabos/shared/lib/responseKinds"

const mount = (extra: Partial<ResponseAttrs> = {}, disabled = false) => {
  const saved = vi.fn()
  function Harness({ outside }: { outside?: string[] }) {
    const [value, setValue] = useState<unknown>(extra.value ?? [])
    return (
      <ResponseAnswer
        attrs={{ kind: "lista", options: [], ...extra, value: outside ?? value }}
        label="Objetivos"
        disabled={disabled}
        onValueChange={(next) => {
          saved(next)
          setValue(next)
        }}
      />
    )
  }
  const view = render(<Harness />)
  const entries = (): HTMLTextAreaElement[] => within(view.container).queryAllByRole<HTMLTextAreaElement>("textbox")
  return {
    ...view,
    saved,
    entries,
    texts: (): string[] => entries().map((entry) => entry.value),
    last: (): unknown => saved.mock.calls.at(-1)?.[0],
    write: (index: number, text: string) => fireEvent.change(entries()[index]!, { target: { value: text } }),
    press: (index: number, key: string, options = {}) => fireEvent.keyDown(entries()[index]!, { key, ...options }),
    button: (name: RegExp | string, index = 0): HTMLButtonElement => within(view.container).getAllByRole<HTMLButtonElement>("button", { name })[index]!,
    reload: (outside: string[]) => view.rerender(<Harness outside={outside} />),
    help: (): string | null => view.container.querySelector("[data-response-help]")?.textContent ?? null,
  }
}

describe("Alto de «Varias respuestas»", () => {
  it("cada renglón mide lo mismo que un campo de una línea y no lleva número", () => {
    render(<ResponseEntries value={["Uno"]} label="Objetivos" max={5} onValueChange={vi.fn()} />)
    const field = screen.getByLabelText("Objetivos, respuesta 1")

    expect(field).toHaveClass("min-h-(--control-height)", "bg-control")
    expect(field).not.toHaveClass("bg-background")
    expect(screen.queryByText("1.")).toBeNull()
  })
})

describe("Varias respuestas", () => {
  it("empieza con un recuadro vacío, y Enter o «Agregar» ponen el siguiente", () => {
    const { entries, texts, write, press, button, last, container } = mount()
    expect(within(container).getByRole("group", { name: "Objetivos" })).toBeTruthy()
    expect(texts()).toEqual([""])
    expect(entries()[0]!.getAttribute("aria-label")).toBe("Objetivos, respuesta 1")

    write(0, "Diseñar bases de datos")
    expect(last()).toEqual(["Diseñar bases de datos"])
    press(0, "Enter")
    expect(document.activeElement).toBe(entries()[1])
    write(1, "Programar consultas")
    expect(last()).toEqual(["Diseñar bases de datos", "Programar consultas"])

    fireEvent.click(button("Agregar"))
    expect(texts()).toEqual(["Diseñar bases de datos", "Programar consultas", ""])
    expect(document.activeElement).toBe(entries()[2])
    expect(last()).toEqual(["Diseñar bases de datos", "Programar consultas"])
  })

  it("«Quitar» borra una, Retroceso borra un recuadro vacío y siempre queda uno", () => {
    const { entries, texts, press, button, last } = mount({ value: ["Uno", "Dos"] })
    fireEvent.click(button(/Quitar/, 0))
    expect(texts()).toEqual(["Dos"])
    expect(last()).toEqual(["Dos"])

    press(0, "Enter")
    press(1, "Backspace")
    expect(texts()).toEqual(["Dos"])
    expect(document.activeElement).toBe(entries()[0])

    fireEvent.click(button(/Quitar/, 0))
    expect(texts()).toEqual([""])
    expect(last()).toEqual([])
    expect(button(/Quitar/, 0).disabled).toBe(true)
  })

  it("pegar varias líneas crea una respuesta por línea", () => {
    const { entries, texts, last } = mount()
    fireEvent.paste(entries()[0]!, { clipboardData: { getData: () => "Uno\n\n Dos \nTres" } })
    expect(texts()).toEqual(["Uno", "Dos", "Tres"])
    expect(last()).toEqual(["Uno", "Dos", "Tres"])
  })

  it("no pierde el recuadro vacío ni lo que se escribe cuando vuelve lo guardado, y muestra lo que llega de fuera", () => {
    const { texts, write, press, reload } = mount()
    write(0, "Uno ")
    press(0, "Enter")
    reload(["Uno"])
    expect(texts()).toEqual(["Uno ", ""])

    reload(["Otra", "Más"])
    expect(texts()).toEqual(["Otra", "Más"])
  })

  it("no deja pasar del máximo, sin decir cuántas escribir", () => {
    const { texts, press, button, help } = mount({ value: ["Uno"], minEntries: 1, maxEntries: 2 })
    expect(help()).toBeNull()
    press(0, "Enter")
    expect(texts()).toEqual(["Uno", ""])
    expect(button("Agregar").disabled).toBe(true)
    press(1, "Enter")
    expect(texts()).toEqual(["Uno", ""])
  })

  it("con un máximo, pegar nunca borra lo ya escrito: entra lo que cabe y avisa de lo que no", () => {
    const pasteIn = (value: string[], index: number, text: string) => {
      const view = mount({ value, maxEntries: 3 })
      fireEvent.paste(view.entries()[index]!, { clipboardData: { getData: () => text } })
      const result = { texts: view.texts(), last: view.last(), notice: view.container.querySelector("[data-entries-notice]")?.textContent ?? null }
      view.unmount()
      return result
    }

    expect(pasteIn(["a", "b"], 0, "x\ny")).toEqual({ texts: ["a", "x", "b"], last: ["a", "x", "b"], notice: "Se superó el límite: se admiten 3 respuestas" })
    expect(pasteIn(["a", "b"], 1, "x")).toEqual({ texts: ["a", "b"], last: undefined, notice: null })
    expect(pasteIn(["a"], 0, "x\ny")).toEqual({ texts: ["a", "x", "y"], last: ["a", "x", "y"], notice: null })
    expect(pasteIn(["a", "b", "c"], 0, "x\ny")).toEqual({ texts: ["a", "b", "c"], last: undefined, notice: "Se superó el límite: se admiten 3 respuestas" })
    expect(pasteIn(["a", "b", "c", "d"], 3, "x\ny")).toEqual({ texts: ["a", "b", "c", "d"], last: undefined, notice: "Se superó el límite: se admiten 3 respuestas" })
  })

  it("el aviso de que no cupo se va al seguir escribiendo", () => {
    const { container, entries, write } = mount({ value: ["a", "b", "c"], maxEntries: 3 })
    fireEvent.paste(entries()[0]!, { clipboardData: { getData: () => "x\ny" } })
    expect(container.querySelector("[data-entries-notice]")).not.toBeNull()
    write(0, "a más")
    expect(container.querySelector("[data-entries-notice]")).toBeNull()
  })

  it("una opcional lo dice, y bloqueada no deja escribir, agregar ni quitar", () => {
    expect(mount({ required: false }).help()).toBe("Opcional")
    const { entries, button } = mount({ value: ["Uno"] }, true)
    expect(entries()[0]!.disabled).toBe(true)
    expect(button("Agregar").disabled).toBe(true)
    expect(button(/Quitar/).disabled).toBe(true)
  })

  it("al quitar una respuesta con texto ofrece deshacerlo, sin tocar lo que se escribió después", () => {
    const undo = vi.spyOn(toast, "undo").mockClear().mockReturnValue(1)
    const { button, last, write, texts } = mount({ value: ["Uno", "Dos", "Tres"] })
    fireEvent.click(button(/Quitar la respuesta/, 1))
    expect(last()).toEqual(["Uno", "Tres"])
    write(1, "Tres y medio")
    act(undo.mock.calls[0]![1])
    expect(last()).toEqual(["Uno", "Dos", "Tres y medio"])
    expect(texts()).toEqual(["Uno", "Dos", "Tres y medio"])
  })

  it("si era la única, al deshacer vuelve ella sola; una vacía se quita sin avisar", () => {
    const undo = vi.spyOn(toast, "undo").mockClear().mockReturnValue(1)
    const { button, last, texts, press } = mount({ value: ["Única"] })
    fireEvent.click(button(/Quitar la respuesta/))
    expect(texts()).toEqual([""])
    act(undo.mock.calls[0]![1])
    expect(last()).toEqual(["Única"])
    expect(texts()).toEqual(["Única"])

    undo.mockClear()
    press(0, "Enter")
    fireEvent.click(button(/Quitar la respuesta/, 1))
    expect(undo).not.toHaveBeenCalled()
  })
})
