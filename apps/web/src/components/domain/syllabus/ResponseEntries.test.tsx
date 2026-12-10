import { fireEvent, render, within } from "@testing-library/react"
import { useState } from "react"
import { describe, expect, it, vi } from "vitest"
import { ResponseAnswer } from "@/components/domain/syllabus/ResponseAnswer"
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

describe("Varias respuestas", () => {
  it("empieza con un recuadro vacío, numerado, y Enter o «Agregar» ponen el siguiente", () => {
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

  it("dice cuántas escribir y no deja pasar del máximo", () => {
    const { texts, press, button, help } = mount({ value: ["Uno"], minEntries: 1, maxEntries: 2 })
    expect(help()).toBe("Escriba de 1 a 2 respuestas")
    press(0, "Enter")
    expect(texts()).toEqual(["Uno", ""])
    expect(button("Agregar").disabled).toBe(true)
    press(1, "Enter")
    expect(texts()).toEqual(["Uno", ""])
  })

  it("una opcional lo dice, y bloqueada no deja escribir, agregar ni quitar", () => {
    expect(mount({ required: false }).help()).toBe("Opcional")
    const { entries, button } = mount({ value: ["Uno"] }, true)
    expect(entries()[0]!.disabled).toBe(true)
    expect(button("Agregar").disabled).toBe(true)
    expect(button(/Quitar/).disabled).toBe(true)
  })
})
