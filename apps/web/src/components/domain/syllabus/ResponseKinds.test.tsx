import { fireEvent, render, screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { ResponseAnswer } from "@/components/domain/syllabus/ResponseAnswer"
import { renderFreeText } from "@/components/domain/syllabus/freeTextRender"
import { answerOf } from "@/lib/questionAnswers"
import type { ResponseAttrs } from "@silabos/shared/lib/responseKinds"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { flush, renderWithProviders } from "@/test/render"

const answer = (attrs: Omit<ResponseAttrs, "options">) => {
  const onValueChange = vi.fn()
  const view = renderWithProviders(<ResponseAnswer attrs={{ options: [], ...attrs }} label="Inicio" onValueChange={onValueChange} />)

  return { ...view, onValueChange, last: (): unknown => onValueChange.mock.calls.at(-1)![0] }
}

describe("Responder una fecha", () => {
  it("se elige en el calendario en español y se guarda AAAA-MM-DD", async () => {
    const { last } = answer({ kind: "fecha", value: "2026-12-09" })
    const group = screen.getByRole("group", { name: "Inicio" })
    const trigger = within(group).getByRole("button")
    expect(trigger.textContent).toContain("9 dic 2026")
    expect(trigger.getAttribute("aria-required")).toBe("true")

    fireEvent.click(trigger)
    await flush()
    expect(screen.getByRole("grid").getAttribute("aria-label")).toContain("diciembre")
    expect(screen.queryByRole("button", { name: /Quitar fecha/ })).toBeNull()
    fireEvent.click(document.querySelector<HTMLButtonElement>('button[data-day="15/12/2026"]')!)
    expect(last()).toBe("2026-12-15")
  })

  it("una fecha opcional se puede quitar y queda sin contestar", async () => {
    const { last } = answer({ kind: "fecha", value: "2026-12-09", required: false })
    fireEvent.click(within(screen.getByRole("group", { name: "Inicio" })).getByRole("button"))
    await flush()
    fireEvent.click(screen.getByRole("button", { name: /Quitar fecha/ }))
    expect(last()).toBe("")
    expect(document.querySelector("[data-response-help]")!.textContent).toBe("Opcional")
  })
})

describe("Responder una hora", () => {
  it("se escribe en un campo de hora con su nombre y se guarda HH:MM", () => {
    const { last } = answer({ kind: "hora", value: "" })
    const input = screen.getByLabelText<HTMLInputElement>("Inicio")
    expect([input.type, input.getAttribute("aria-required")]).toEqual(["time", "true"])
    expect(document.querySelector("textarea")).toBeNull()
    fireEvent.change(input, { target: { value: "14:30" } })
    expect(last()).toBe("14:30")
    expect(screen.queryByRole("button", { name: /Quitar hora/ })).toBeNull()
  })

  it("una hora opcional se puede quitar con un botón de solo icono", () => {
    const { last } = answer({ kind: "hora", value: "08:00", required: false })
    const clear = screen.getByRole("button", { name: /Quitar hora/ })
    expect([clear.textContent, Boolean(clear.querySelector("svg"))]).toEqual(["", true])
    fireEvent.click(clear)
    expect(last()).toBe("")
  })
})

describe("Responder una escala lineal", () => {
  it("muestra los números de la escala en fila, con las etiquetas en los extremos, y guarda el número", () => {
    const { last, container } = answer({ kind: "escala", value: null, scaleMin: 0, scaleMax: 4, minLabel: "Nada", maxLabel: "Mucho" })
    const group = screen.getByRole("radiogroup", { name: "Inicio" })
    expect(within(group).getAllByRole("radio").map((item) => item.textContent)).toEqual(["0", "1", "2", "3", "4"])
    const row = container.querySelector("[data-response-scale]")!
    expect([...row.children].map((child) => child.textContent)).toEqual(["Nada", "01234", "Mucho"])

    fireEvent.click(within(group).getByRole("radio", { name: "3" }))
    expect(last()).toBe(3)
    expect(screen.queryByRole("button", { name: /Quitar elección/ })).toBeNull()
  })

  it("de 1 a 5 sin etiquetas, y una opcional se quita con «Quitar elección»", () => {
    const { last } = answer({ kind: "escala", value: 2, required: false })
    expect(within(screen.getByRole("radiogroup", { name: "Inicio" })).getAllByRole("radio").map((item) => [item.textContent, item.getAttribute("aria-checked")])).toEqual([
      ["1", "false"],
      ["2", "true"],
      ["3", "false"],
      ["4", "false"],
      ["5", "false"],
    ])
    fireEvent.click(screen.getByRole("button", { name: /Quitar elección/ }))
    expect(last()).toBeNull()
  })
})

describe("Responder una respuesta corta", () => {
  it("se escribe en un cuadro de una línea, sin la cinta de formato", () => {
    const { last } = answer({ kind: "texto", value: "", singleLine: true })
    const input = screen.getByLabelText<HTMLInputElement>("Inicio")
    expect([input.tagName, input.getAttribute("maxlength")]).toEqual(["INPUT", "3000"])
    expect(document.querySelector("textarea")).toBeNull()
    fireEvent.change(input, { target: { value: "Laboratorio 3" } })
    expect(last()).toBe("Laboratorio 3")
  })

  it("un párrafo sigue con el cuadro de varias líneas", () => {
    answer({ kind: "texto", value: "" })
    expect(screen.getByLabelText("Inicio").tagName).toBe("TEXTAREA")
  })
})

describe("Responder un número", () => {
  it("sin decimales solo admite enteros", () => {
    const { last } = answer({ kind: "numero", value: null })
    const input = screen.getByLabelText<HTMLInputElement>("Inicio")
    expect([input.getAttribute("inputmode"), input.getAttribute("maxlength"), input.getAttribute("aria-required")]).toEqual(["numeric", "12", "true"])
    fireEvent.change(input, { target: { value: "12,5" } })
    expect(last()).toBe(12)
    fireEvent.change(input, { target: { value: "2026" } })
    expect(last()).toBe(2026)
    for (const key of [",", "."]) expect(fireEvent(input, new InputEvent("beforeinput", { data: key, bubbles: true, cancelable: true })), key).toBe(false)
  })

  it("con decimales se escribe y se muestra con coma, también si se teclea un punto, y se guarda como número", () => {
    const { last, rerender } = answer({ kind: "numero", value: null, decimals: true })
    const input = screen.getByLabelText<HTMLInputElement>("Inicio")
    expect([input.getAttribute("inputmode"), input.getAttribute("maxlength"), input.getAttribute("aria-required")]).toEqual(["decimal", "15", "true"])
    fireEvent.change(input, { target: { value: "12," } })
    expect(last()).toBe(12)
    const written = vi.fn()
    rerender(<ResponseAnswer attrs={{ kind: "numero", options: [], value: 12, decimals: true }} label="Inicio" onValueChange={written} />)
    expect(screen.getByLabelText<HTMLInputElement>("Inicio").value).toBe("12,")
    fireEvent.change(screen.getByLabelText("Inicio"), { target: { value: "12.555abc" } })
    expect(written).toHaveBeenLastCalledWith(12.55)
    rerender(<ResponseAnswer attrs={{ kind: "numero", options: [], value: 12.55, decimals: true }} label="Inicio" onValueChange={written} />)
    expect(screen.getByLabelText<HTMLInputElement>("Inicio").value).toBe("12,55")
    rerender(<ResponseAnswer attrs={{ kind: "numero", options: [], value: 7.25, decimals: true }} label="Inicio" onValueChange={written} />)
    expect(screen.getByLabelText<HTMLInputElement>("Inicio").value).toBe("7,25")
  })

  it("uno opcional se borra sin contestar", () => {
    const { last } = answer({ kind: "numero", value: 4, required: false })
    expect(screen.getByLabelText<HTMLInputElement>("Inicio").value).toBe("4")
    fireEvent.change(screen.getByLabelText("Inicio"), { target: { value: "" } })
    expect(last()).toBeNull()
  })
})

describe("La vista de lectura de las respuestas nuevas", () => {
  const response = (kind: string, value: unknown): DocumentNode => ({ type: "response", attrs: { kind, options: [], value: value as never } })

  it("imprime el número con coma y la respuesta corta tal cual", () => {
    const document: DocumentNode = { type: "doc", content: [{ type: "paragraph", content: [response("numero", 12.5), { type: "text", text: " · " }, { type: "response", attrs: { kind: "texto", options: [], value: "Aula 3", singleLine: true } }] }] }
    const { container } = render(<>{renderFreeText(document)}</>)
    expect(container.textContent).toBe("12,5 · Aula 3")
  })

  it("imprime la fecha dd-mm-aaaa, la hora y el número; sin contestar, el nombre del tipo", () => {
    const document: DocumentNode = { type: "doc", content: [{ type: "paragraph", content: [response("fecha", "2026-12-09"), { type: "text", text: " · " }, response("hora", "07:45"), { type: "text", text: " · " }, response("escala", 4), { type: "text", text: " · " }, response("hora", "")] }] }
    const { container } = render(<>{renderFreeText(document)}</>)
    expect(container.textContent).toBe("09-12-2026 · 07:45 · 4 · Hora")
  })

  it("una fecha, una hora o una escala vacías cuentan como sin responder", () => {
    expect(answerOf({ template: response("fecha", ""), value: response("fecha", "") })).toBeNull()
    expect(answerOf({ template: response("escala", null), value: response("escala", null) })).toBeNull()
    expect(answerOf({ template: response("escala", null), value: response("escala", 0) })).toBe(0)
  })
})

describe("Responder un número con límites", () => {
  it.each([[{ minValue: 1, maxValue: 10 }, "Del 1 al 10"], [{ minValue: 0.5, decimals: true }, "Desde 0,5"], [{ maxValue: 40, required: false }, "Hasta 40 · Opcional"]])("dice entre qué valores va: %j", (settings, text) => {
    answer({ kind: "numero", value: null, ...settings })
    expect(document.querySelector("[data-response-help]")!.textContent).toBe(text)
  })
})
