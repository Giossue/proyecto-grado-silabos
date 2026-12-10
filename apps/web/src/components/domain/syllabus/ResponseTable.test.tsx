import { fireEvent, render, screen } from "@testing-library/react"
import { useState } from "react"
import { describe, expect, it, vi } from "vitest"
import { renderFreeText } from "@/components/domain/syllabus/freeTextRender"
import { ResponseAnswer } from "@/components/domain/syllabus/ResponseAnswer"
import { responseAttrs } from "@silabos/shared/lib/responseKinds"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

const text = (value: string, attrs: DocumentNode["attrs"] = {}): DocumentNode => ({ type: "tableCell", attrs, content: [{ type: "paragraph", content: value ? [{ type: "text", text: value }] : [] }] })
const cell = (id: string, kind = "texto", extra: Record<string, unknown> = {}): DocumentNode => ({ type: "tableCell", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind, options: [], value: null, id, ...extra } as never }] }] })
const row = (...content: DocumentNode[]): DocumentNode => ({ type: "tableRow", content })
const table: DocumentNode = {
  type: "table",
  content: [
    row(text("Unidad No.", { rowspan: 2, backgroundColor: "#DBE5F1", bold: true, colwidth: [100] }), text("Nombre", { colwidth: [100] }), cell("nombre", "texto", { singleLine: true })),
    row(text("Modalidad"), cell("modalidad", "una", { options: [{ const: "o1", title: "Presencial" }] })),
    row(text("Contenidos"), text("Horas"), text("Inicio")),
    row(cell("contenidos", "texto", { help: "Tema(s): Subtemas" }), cell("horas", "numero", { decimals: true }), cell("inicio", "fecha")),
  ],
}

const mount = (value: unknown = {}, props: { disabled?: boolean } = {}, design: DocumentNode = table) => {
  const written = vi.fn()
  const Harness = () => {
    const [current, setCurrent] = useState(value)
    const change = (next: unknown): void => {
      written(next)
      setCurrent(next)
    }
    return <ResponseAnswer attrs={responseAttrs({ type: "response", attrs: { kind: "tabla", options: [], value: current as never, table: design as never } })} label="Unidades" onValueChange={change} {...props} />
  }
  return { written, ...render(<Harness />) }
}

describe("Responder una tabla", () => {
  it("dibuja la misma cuadrícula, con sus celdas combinadas, su color y sus anchos", () => {
    const { container } = mount()
    const cells = [...container.querySelectorAll("td")]

    expect(screen.getByRole("table", { name: "Unidades" })).toBeTruthy()
    expect(container.querySelectorAll("tr")).toHaveLength(4)
    expect(cells[0]!.rowSpan).toBe(2)
    expect(cells[0]!.style.backgroundColor).toBe("rgb(219, 229, 241)")
    expect(cells[0]!.style.fontWeight).toBe("bold")
    expect(cells[0]!.textContent).toBe("Unidad No.")
    expect(container.querySelectorAll("col")).toHaveLength(3)
    expect(container.querySelectorAll("[data-answer-cell]")).toHaveLength(5)
  })

  it("cada celda se llena según su tipo y se guarda por su clave", () => {
    const { written } = mount()
    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Fundamentos" } })
    expect(written).toHaveBeenLastCalledWith({ nombre: "Fundamentos" })
    fireEvent.change(screen.getByLabelText("Horas"), { target: { value: "2.5" } })
    expect(written).toHaveBeenLastCalledWith({ nombre: "Fundamentos", horas: 2.5 })
    expect(screen.getByLabelText<HTMLInputElement>("Horas").value).toBe("2,5")
    expect(screen.getByLabelText("Elegir en Modalidad")).toBeTruthy()
    expect(screen.getByRole("group", { name: "Inicio" })).toBeTruthy()
  })

  it("una celda que se borra deja de contar como llena", () => {
    const { written } = mount({ nombre: "Fundamentos", horas: 3 })
    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "" } })
    expect(written).toHaveBeenLastCalledWith({ horas: 3 })
  })

  it("la ayuda de una celda de texto sale dentro de ella, en gris", () => {
    const { container } = mount()
    expect(screen.getByLabelText<HTMLTextAreaElement>("Contenidos").placeholder).toBe("Tema(s): Subtemas")
    expect(container.querySelector("[data-response-help]")).toBeNull()
  })

  it("una respuesta corta no admite saltos de línea", () => {
    const { written } = mount()
    fireEvent.change(screen.getByLabelText("Nombre"), { target: { value: "Uno\nDos" } })
    expect(written).toHaveBeenLastCalledWith({ nombre: "Uno Dos" })
  })

  it("no se puede llenar si está apagada", () => {
    mount({}, { disabled: true })
    expect(screen.getByLabelText<HTMLTextAreaElement>("Nombre").disabled).toBe(true)
    expect(screen.getByLabelText<HTMLInputElement>("Horas").disabled).toBe(true)
  })
})

describe("Filas que el docente agrega", () => {
  const books: DocumentNode = {
    type: "table",
    content: [
      row(text("Básica", { rowspan: 3 }), text("Autor"), text("Año")),
      { ...row(cell("autor", "texto", { singleLine: true }), cell("anio", "numero")), attrs: { repeat: { id: "fila_libros", name: "libro", max: 3 } } },
      row(text("Total"), cell("total", "numero")),
    ],
  }
  const button = (name: string): HTMLButtonElement => screen.getByRole<HTMLButtonElement>("button", { name })

  it("«Agregar libro» suma una fila y «Quitar libro» la saca, sin pasar del máximo ni bajar del mínimo", () => {
    const { written, container } = mount({}, {}, books)
    expect(container.querySelectorAll("tr")).toHaveLength(3)
    expect(button("Quitar libro 1").disabled).toBe(true)

    fireEvent.change(screen.getByLabelText("Autor, libro 1"), { target: { value: "Uno" } })
    expect(written).toHaveBeenLastCalledWith({ fila_libros: [{ autor: "Uno" }] })
    fireEvent.click(button("Agregar libro"))
    expect(written).toHaveBeenLastCalledWith({ fila_libros: [{ autor: "Uno" }, {}] })
    fireEvent.change(screen.getByLabelText("Año, libro 2"), { target: { value: "1994" } })
    fireEvent.change(screen.getByLabelText("Total"), { target: { value: "2" } })
    expect(written).toHaveBeenLastCalledWith({ fila_libros: [{ autor: "Uno" }, { anio: 1994 }], total: 2 })

    fireEvent.click(button("Agregar libro"))
    expect(button("Agregar libro").disabled).toBe(true)
    expect(container.querySelector("td")!.rowSpan).toBe(5)
    fireEvent.click(button("Quitar libro 1"))
    expect(written).toHaveBeenLastCalledWith({ fila_libros: [{ anio: 1994 }, {}], total: 2 })
    expect(screen.getByLabelText<HTMLInputElement>("Año, libro 1").value).toBe("1994")
  })

  it("empieza con las filas mínimas", () => {
    const least = structuredClone(books)
    least.content![1]!.attrs = { repeat: { id: "fila_libros", min: 2 } }
    mount({}, {}, least)
    expect(screen.getByLabelText("Autor, fila 2")).toBeTruthy()
    expect(button("Agregar fila").disabled).toBe(false)
    expect(button("Quitar fila 2").disabled).toBe(true)
  })

  it("no se tocan si está apagada", () => {
    mount({ fila_libros: [{ autor: "Uno" }, { autor: "Dos" }] }, { disabled: true }, books)
    expect([button("Agregar libro").disabled, button("Quitar libro 1").disabled]).toEqual([true, true])
  })
})

describe("La vista de lectura de una tabla", () => {
  it("muestra la cuadrícula con cada respuesta en su celda", () => {
    const document: DocumentNode = { type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "tabla", options: [], value: { nombre: "Fundamentos", horas: 2.5, modalidad: "o1", inicio: "2027-03-01" }, table: table as never } }] }] }
    const { container } = render(<>{renderFreeText(document)}</>)
    const rows = [...container.querySelectorAll("tr")].map((line) => [...line.querySelectorAll("td")].map((part) => part.textContent))

    expect(container.querySelector("p table")).toBeNull()
    expect(rows).toEqual([["Unidad No.", "Nombre", "Fundamentos"], ["Modalidad", "Presencial"], ["Contenidos", "Horas", "Inicio"], ["Texto", "2,5", "01/03/2027"]])
  })
})
