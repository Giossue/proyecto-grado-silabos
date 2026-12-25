import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { useState } from "react"
import { describe, expect, it, vi } from "vitest"
import { renderFreeText } from "@/components/domain/syllabus/freeTextRender"
import { ResponseAnswer } from "@/components/domain/syllabus/ResponseAnswer"
import { Field } from "@/components/ui/field"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import { toast } from "@/lib/toast"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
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

const mount = (value: unknown = {}, { invalid, ...props }: { disabled?: boolean; invalid?: boolean } = {}, design: DocumentNode = table) => {
  const written = vi.fn()
  const Harness = () => {
    const [current, setCurrent] = useState(value)
    const change = (next: unknown): void => {
      written(next)
      setCurrent(next)
    }
    const answer = <ResponseAnswer attrs={responseAttrs({ type: "response", attrs: { kind: "tabla", options: [], value: current as never, table: design as never } })} label="Unidades" onValueChange={change} {...props} />
    return invalid === undefined ? answer : <Field data-invalid={invalid}>{answer}</Field>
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

  it("lo que se llena va en el gris de los campos y los títulos como en las tablas de la web; «Quitar fila» queda fuera del marco", () => {
    const repeated: DocumentNode = { ...table, content: table.content!.map((line, index) => (index === 3 ? { ...line, attrs: { repeat: { id: "filas" } } } : line)) }
    const { container } = mount({}, {}, repeated)

    for (const answered of container.querySelectorAll("[data-answer-cell]")) expect(answered).toHaveClass("bg-background", "[--card:var(--answer-hover)]", "[--muted:var(--answer-hover)]")
    const [title] = container.querySelectorAll("td")
    expect(title).toHaveClass("font-medium", "break-normal")
    expect(title).not.toHaveClass("bg-background")
    const outside = [...container.querySelectorAll("td")].filter((cell) => !cell.classList.contains("border"))
    expect(outside).toHaveLength(1)
    expect(outside[0]!.querySelector("button")).toHaveAccessibleName("Quitar fila 1")
    for (const line of container.querySelectorAll("tr")) expect(line).toHaveClass("border-0")
  })

  it("con un error el rojo va en el borde de cada celda obligatoria vacía, y se quita al llenarla sin perder el cursor", () => {
    const mark = (id: string) => cell(id, "una", { options: [{ const: "x", title: "X" }], display: "marca" })
    const levels: DocumentNode = { type: "table", content: [row(text("Resultado"), text("ALTA"), text("MEDIA"), text("Horas")), { ...row(cell("resultado"), mark("alta"), mark("media"), cell("horas", "numero", { required: false })), attrs: { repeat: { id: "fila" } } }] }
    const { container } = mount({}, { invalid: true }, levels)
    const red = () => [...container.querySelectorAll("[data-answer-cell]")].map((held) => held.hasAttribute("data-missing-cell"))
    const written = screen.getByRole("textbox", { name: "Resultado, fila 1" })

    expect(red()).toEqual([true, true, true, false])
    expect(written).toHaveAttribute("aria-invalid", "true")
    expect(screen.getByRole("textbox", { name: "Horas, fila 1" })).not.toHaveAttribute("aria-invalid")

    written.focus()
    fireEvent.change(written, { target: { value: "Diseña" } })
    expect(red()).toEqual([false, true, true, false])
    expect(screen.getByRole("textbox", { name: "Resultado, fila 1" })).toHaveFocus()
    fireEvent.click(screen.getByRole("checkbox", { name: "MEDIA, fila 1" }))
    expect(red()).toEqual([false, false, false, false])
  })

  it("con un error se abren las tablas donde falta algo, también una agregada en blanco, y su título lleva cuántas", () => {
    const units: DocumentNode = { type: "table", attrs: { repeat: { id: "unidades" } }, content: [row(text("Nombre"), cell("nombre")), row(text("Resultados"), cell("resultados"))] }
    const value = { unidades: [{ nombre: "Uno", resultados: "Listo" }, { nombre: "Dos" }, {}] }
    const answer = (invalid: boolean) => (
      <Field data-invalid={invalid}>
        <ResponseAnswer attrs={responseAttrs({ type: "response", attrs: { kind: "tabla", options: [], value: value as never, table: units as never } })} label="Unidades" onValueChange={() => undefined} />
      </Field>
    )
    const { container, rerender } = render(answer(false))
    const opened = () => [...container.querySelectorAll("[data-fold]")].map((fold) => !fold.hasAttribute("hidden"))
    expect(opened()).toEqual([false, false, false])

    rerender(answer(true))
    expect(opened()).toEqual([false, true, true])
    expect(container.querySelectorAll("[data-missing-cell]")).toHaveLength(3)
    expect([...container.querySelectorAll("[data-missing-count]")].map((count) => count.textContent)).toEqual(["1 por completar", "2 por completar"])
  })

  it("sin error ninguna celda va en rojo", () => {
    const { container } = mount({}, { invalid: false })
    expect(container.querySelector("[data-missing-cell], [aria-invalid='true']")).toBeNull()
  })

  it("en las celdas de marcar con X se marca una sola por fila, y se quita volviendo a pulsar", () => {
    const mark = (id: string) => cell(id, "una", { options: [{ const: "x", title: "X" }], display: "marca" })
    const levels: DocumentNode = { type: "table", content: [row(text("Resultado"), text("ALTA"), text("MEDIA")), { ...row(cell("resultado"), mark("alta"), mark("media")), attrs: { repeat: { id: "fila" } } }] }
    const { written } = mount({}, {}, levels)
    const box = (name: string) => screen.getByRole("checkbox", { name })

    fireEvent.click(box("ALTA, fila 1"))
    expect(written).toHaveBeenLastCalledWith({ fila: [{ alta: "x" }] })
    expect(box("ALTA, fila 1").textContent).toBe("X")
    fireEvent.click(box("MEDIA, fila 1"))
    expect(written).toHaveBeenLastCalledWith({ fila: [{ media: "x" }] })
    expect(box("ALTA, fila 1")).not.toBeChecked()
    fireEvent.click(box("MEDIA, fila 1"))
    expect(written).toHaveBeenLastCalledWith({ fila: [{}] })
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

  it("lo que se escribe en una celda sigue la alineación de su columna; sin alineación, los números van al centro", () => {
    const aligned: DocumentNode = {
      type: "table",
      content: [
        row(text("Contenidos"), text("Horas"), text("Semanas")),
        row({ ...cell("contenidos", "texto"), attrs: { textAlign: "center" } }, { ...cell("horas", "numero"), attrs: { textAlign: "right" } }, cell("semanas", "numero")),
      ],
    }
    mount({}, {}, aligned)
    expect(screen.getByLabelText("Contenidos")).toHaveClass("text-center")
    expect(screen.getByLabelText("Horas")).toHaveClass("text-right")
    expect(screen.getByLabelText("Horas")).not.toHaveClass("text-center")
    expect(screen.getByLabelText("Semanas")).toHaveClass("text-center")
  })

  it("una celda justificada justifica lo que se escribe en ella, también los números, y la celda misma", () => {
    const justified: DocumentNode = {
      type: "table",
      content: [
        row(text("Contenidos"), text("Horas")),
        row({ ...cell("contenidos", "texto"), attrs: { textAlign: "justify" } }, { ...cell("horas", "numero"), attrs: { textAlign: "justify" } }),
      ],
    }
    mount({}, {}, justified)
    expect(screen.getByLabelText("Contenidos")).toHaveClass("text-justify")
    expect(screen.getByLabelText("Horas")).toHaveClass("text-justify")
    expect(screen.getByLabelText("Horas")).not.toHaveClass("text-center")
    expect(screen.getByLabelText("Contenidos").closest("td")!.style.textAlign).toBe("justify")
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
      { ...row(cell("autor", "texto", { singleLine: true }), cell("anio", "numero")), attrs: { repeat: { id: "fila_libros" } } },
      row(text("Total"), cell("total", "numero")),
    ],
  }
  const levels: DocumentNode = { type: "table", content: [row(text("Resultado"), text("Perfil")), { ...row(cell("resultado"), cell("perfil", "texto", { joinable: true })), attrs: { repeat: { id: "fila" } } }] }
  const button = (name: string): HTMLButtonElement => screen.getByRole<HTMLButtonElement>("button", { name })

  it("«Agregar fila» suma una y «Quitar fila» la saca, sin dejar la tabla sin ninguna", () => {
    const { written, container } = mount({}, {}, books)
    expect(container.querySelectorAll("tr")).toHaveLength(3)
    expect(button("Quitar fila 1").disabled).toBe(true)

    fireEvent.change(screen.getByLabelText("Autor, fila 1"), { target: { value: "Uno" } })
    expect(written).toHaveBeenLastCalledWith({ fila_libros: [{ autor: "Uno" }] })
    fireEvent.click(button("Agregar fila"))
    expect(written).toHaveBeenLastCalledWith({ fila_libros: [{ autor: "Uno" }, {}] })
    fireEvent.change(screen.getByLabelText("Año, fila 2"), { target: { value: "1994" } })
    fireEvent.change(screen.getByLabelText("Total"), { target: { value: "2" } })
    expect(written).toHaveBeenLastCalledWith({ fila_libros: [{ autor: "Uno" }, { anio: 1994 }], total: 2 })

    fireEvent.click(button("Agregar fila"))
    expect(container.querySelector("td")!.rowSpan).toBe(5)
    fireEvent.click(button("Quitar fila 1"))
    expect(written).toHaveBeenLastCalledWith({ fila_libros: [{ anio: 1994 }, {}], total: 2 })
    expect(screen.getByLabelText<HTMLInputElement>("Año, fila 1").value).toBe("1994")
  })

  describe("deshacer al quitar una fila", () => {
    const three = { fila_libros: [{ autor: "Uno" }, { autor: "Dos" }, { autor: "Tres" }] }
    const removing = (name: string): (() => void) => {
      const undo = vi.spyOn(toast, "undo").mockClear().mockReturnValue(1)
      fireEvent.click(button(name))
      expect(undo).toHaveBeenCalledWith("Fila quitada", expect.any(Function))
      const back = undo.mock.calls[0]![1]
      return () => act(back)
    }

    it("la devuelve a su sitio tal como estaba", () => {
      const { written } = mount(three, {}, books)
      const undo = removing("Quitar fila 2")
      expect(written).toHaveBeenLastCalledWith({ fila_libros: [{ autor: "Uno" }, { autor: "Tres" }] })
      undo()
      expect(written).toHaveBeenLastCalledWith(three)
    })

    it("respeta lo que se escribió después de quitarla", () => {
      const { written } = mount(three, {}, books)
      const undo = removing("Quitar fila 1")
      fireEvent.change(screen.getByLabelText("Autor, fila 2"), { target: { value: "Tres, segunda edición" } })
      undo()
      expect(written).toHaveBeenLastCalledWith({ fila_libros: [{ autor: "Uno" }, { autor: "Dos" }, { autor: "Tres, segunda edición" }] })
    })

    it("también devuelve las celdas que estaban unidas", () => {
      const joined = { fila: [{ resultado: "A", perfil: "Crear" }, { resultado: "B", "+unidas": ["perfil"] }, { resultado: "C" }] }
      const { written } = mount(joined, {}, levels)
      const undo = removing("Quitar fila 1")
      expect(written).toHaveBeenLastCalledWith({ fila: [{ resultado: "B", perfil: "Crear" }, { resultado: "C" }] })
      undo()
      expect(written).toHaveBeenLastCalledWith(joined)
    })

    it("una fila vacía se quita sin avisar", () => {
      const undo = vi.spyOn(toast, "undo").mockClear()
      mount({ fila_libros: [{ autor: "Uno" }, {}] }, {}, books)
      fireEvent.click(button("Quitar fila 2"))
      expect(undo).not.toHaveBeenCalled()
    })
  })

  it("llega hasta cien filas", () => {
    mount({ fila_libros: Array.from({ length: 100 }, () => ({})) }, {}, books)
    expect(button("Agregar fila").disabled).toBe(true)
  })

  it("une una celda con la de arriba y la separa, sin perder lo escrito", () => {
    const { written, container } = mount({ fila: [{ resultado: "A", perfil: "Crear" }, { resultado: "B", perfil: "Innovar" }, { resultado: "C" }] }, {}, levels)
    expect(screen.queryByRole("button", { name: /Unir.*fila 1/ })).toBeNull()
    expect(screen.queryByRole("button", { name: /Resultado/ })).toBeNull()

    fireEvent.click(button("Unir con la de arriba: Perfil, fila 2"))
    expect(written).toHaveBeenLastCalledWith({ fila: [{ resultado: "A", perfil: "Crear\nInnovar" }, { resultado: "B", "+unidas": ["perfil"] }, { resultado: "C" }] })
    fireEvent.click(button("Unir con la de arriba: Perfil, fila 3"))
    const profile = screen.getByLabelText("Perfil, fila 1").closest("td")!
    expect(profile.rowSpan).toBe(3)
    fireEvent.click(profile)
    expect(screen.getByLabelText("Perfil, fila 1")).toHaveFocus()
    expect(screen.queryByLabelText("Perfil, fila 2")).toBeNull()
    expect([...container.querySelectorAll("tr")].map((line) => line.querySelectorAll("td.border").length)).toEqual([2, 2, 1, 1])

    fireEvent.click(button("Quitar fila 1"))
    expect(written).toHaveBeenLastCalledWith({ fila: [{ resultado: "B", perfil: "Crear\nInnovar" }, { resultado: "C", "+unidas": ["perfil"] }] })
    fireEvent.click(button("Separar: Perfil, fila 1"))
    expect(written).toHaveBeenLastCalledWith({ fila: [{ resultado: "B", perfil: "Crear\nInnovar" }, { resultado: "C" }] })
  })

  it("no une si está apagada ni si lo escrito no cabe en una celda", () => {
    const long = "x".repeat(2000)
    const { unmount } = mount({ fila: [{ perfil: long }, { perfil: long }] }, {}, levels)
    expect(screen.queryByRole("button", { name: /Unir/ })).toBeNull()
    unmount()
    mount({ fila: [{ perfil: "A" }, { "+unidas": ["perfil"] }, {}] }, { disabled: true }, levels)
    expect(screen.queryByRole("button", { name: /Unir|Separar/ })).toBeNull()
    expect(screen.getByLabelText("Perfil, fila 1").closest("td")!.rowSpan).toBe(2)
  })

  it("no se tocan si está apagada", () => {
    mount({ fila_libros: [{ autor: "Uno" }, { autor: "Dos" }] }, { disabled: true }, books)
    expect([button("Agregar fila").disabled, button("Quitar fila 1").disabled]).toEqual([true, true])
  })
})

describe("La vista de lectura de una tabla", () => {
  it("muestra la cuadrícula con cada respuesta en su celda", () => {
    const document: DocumentNode = { type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "tabla", options: [], value: { nombre: "Fundamentos", horas: 2.5, modalidad: "o1", inicio: "2027-03-01" }, table: table as never } }] }] }
    const { container } = render(<>{renderFreeText(document)}</>)
    const rows = [...container.querySelectorAll("tr")].map((line) => [...line.querySelectorAll("td")].map((part) => part.textContent))

    expect(container.querySelector("p table")).toBeNull()
    expect(rows).toEqual([["Unidad No.", "Nombre", "Fundamentos"], ["Modalidad", "Presencial"], ["Contenidos", "Horas", "Inicio"], ["Texto", "2,5", "01-03-2027"]])
  })
})

describe("Una fila de libros", () => {
  const books = (library: boolean): DocumentNode => ({
    type: "table",
    content: [row(text("Autor"), text("Título")), { ...row(cell("autor"), cell("titulo")), attrs: { repeat: { id: "fila", ...(library ? { library } : {}) } } }],
  })

  it("deja buscar en la biblioteca solo si la plantilla lo dice", () => {
    const client = new QueryClient()
    const show = (library: boolean) => render(<QueryClientProvider client={client}><ResponseAnswer attrs={responseAttrs({ type: "response", attrs: { kind: "tabla", options: [], value: {}, table: books(library) as never } })} label="Libros" onValueChange={vi.fn()} /></QueryClientProvider>)
    const { unmount } = show(false)
    expect(screen.queryByRole("button", { name: "Buscar en la biblioteca física" })).toBeNull()
    unmount()
    show(true)
    expect(screen.getByRole("button", { name: "Buscar en la biblioteca física" })).toBeTruthy()
  })
})

describe("Una tabla que se repite, con celdas que se llenan solas", () => {
  const auto = (kind: string, goal?: string): DocumentNode => ({ type: "tableCell", content: [{ type: "paragraph", content: [{ type: "auto", attrs: { kind, ...(goal ? { goal } : {}) } }] }] })
  const units: DocumentNode = {
    type: "table",
    attrs: { repeat: { id: "tabla" } },
    content: [
      row(text("Unidad No."), auto("numero"), cell("nombre", "texto", { singleLine: true })),
      row(text("Semana"), text("ACD"), text("APE")),
      { ...row(auto("numero"), cell("acd", "numero", { decimals: true }), cell("ape", "numero")), attrs: { repeat: { id: "fila" } } },
      row(text("Total"), auto("suma", "horas_docencia"), auto("suma", "horas_practicas")),
    ],
  }
  const two = { tabla: [{ nombre: "Uno", fila: [{ acd: 1.5 }, { acd: 2 }] }, { nombre: "Dos", fila: [{ acd: 4 }] }] }
  const tables = (container: HTMLElement) => [...container.querySelectorAll("table")].map((node) => [...node.querySelectorAll("tr")].map((line) => [...line.querySelectorAll("td")].map((part) => part.querySelector<HTMLInputElement>("input,textarea")?.value ?? part.textContent)))
  const hours = (variables: Record<string, string>) => setTemplateRuntime({ document: {}, variables: {}, blocks: {} } as unknown as TemplateDefinitionPayload, variables)

  it("numera, suma y sigue la cuenta de una tabla a la otra", () => {
    const { container } = mount(two, {}, units)
    expect(tables(container)).toEqual([
      [["Unidad No.", "1", "Uno"], ["Semana", "ACD", "APE"], ["1", "1,5", "", ""], ["2", "2", "", ""], ["Total", "3,5", ""]],
      [["Unidad No.", "2", "Dos"], ["Semana", "ACD", "APE"], ["3", "4", "", ""], ["Total", "4", ""]],
    ])
  })

  it("agrega tablas y escribe en cada una", () => {
    const { written } = mount({}, {}, units)
    expect(screen.queryByRole("button", { name: /Quitar tabla/ })).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Agregar tabla" }))
    expect(written).toHaveBeenLastCalledWith({ tabla: [{}, {}] })
    fireEvent.change(screen.getByLabelText("ACD, tabla 2, fila 1"), { target: { value: "4" } })
    expect(written).toHaveBeenLastCalledWith({ tabla: [{}, { fila: [{ acd: 4 }] }] })
    fireEvent.click(screen.getAllByRole("button", { name: "Agregar fila" })[1]!)
    expect(written).toHaveBeenLastCalledWith({ tabla: [{}, { fila: [{ acd: 4 }, {}] }] })
  })

  it("quita una tabla, y pregunta antes si tiene algo escrito", () => {
    const { written } = mount({ tabla: [{ nombre: "Uno" }, {}] }, {}, units)
    fireEvent.click(screen.getByRole("button", { name: "Quitar tabla 2" }))
    expect(written).toHaveBeenLastCalledWith({ tabla: [{ nombre: "Uno" }] })
    fireEvent.click(screen.getByRole("button", { name: "Agregar tabla" }))
    fireEvent.click(screen.getByRole("button", { name: "Quitar tabla 1" }))
    expect(written).toHaveBeenLastCalledWith({ tabla: [{ nombre: "Uno" }, {}] })
    fireEvent.click(screen.getByRole("button", { name: "Quitar tabla" }))
    expect(written).toHaveBeenLastCalledWith({ tabla: [{}] })
  })

  const fold = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name}`) })

  it("cada tabla se pliega con su número y lo primero escrito; una sola sale abierta y varias, cerradas", () => {
    mount({ tabla: [{ nombre: "Uno" }] }, {}, units)
    expect(fold("Tabla 1").getAttribute("aria-expanded")).toBe("true")
    cleanup()
    const { container } = mount(two, {}, units)
    expect(fold("Tabla 1").getAttribute("aria-expanded")).toBe("false")
    expect(fold("Tabla 2").getAttribute("aria-expanded")).toBe("false")
    expect(fold("Tabla 1").textContent).toBe("Tabla 1Uno")
    expect(fold("Tabla 2").textContent).toBe("Tabla 2Dos")
    expect(container.querySelectorAll("table")).toHaveLength(2)
    fireEvent.click(fold("Tabla 2"))
    expect(fold("Tabla 2").getAttribute("aria-expanded")).toBe("true")
    expect(screen.getAllByRole("button", { name: "Agregar fila" })).toHaveLength(1)
  })

  it("cada tabla se desliza al plegarse en un elemento propio, no en el que mide Radix; la recién agregada entra deslizándose", () => {
    const { container } = mount({ tabla: [{ nombre: "Uno" }] }, {}, units)
    const folds = () => [...container.querySelectorAll<HTMLElement>("[data-table-copies] [data-fold]")]
    expect(folds().map((node) => node.dataset.fold)).toEqual(["still"])
    expect(folds()[0]!.hasAttribute("data-slot")).toBe(false)
    expect(folds()[0]!.querySelector("[data-slot='accordion-content']")!.hasAttribute("hidden")).toBe(false)
    fireEvent.click(fold("Tabla 1"))
    expect(folds()[0]!.hidden).toBe(true)
    fireEvent.click(fold("Tabla 1"))
    expect(folds()[0]!.hidden).toBe(false)
    fireEvent.click(screen.getByRole("button", { name: "Agregar tabla" }))
    expect(folds().map((node) => node.dataset.fold)).toEqual(["sliding", "sliding"])
  })

  it("la tabla que se agrega se abre y, al quitar una, las abiertas siguen abiertas", () => {
    mount(two, {}, units)
    fireEvent.click(screen.getByRole("button", { name: "Agregar tabla" }))
    expect(fold("Tabla 3").getAttribute("aria-expanded")).toBe("true")
    fireEvent.click(screen.getByRole("button", { name: "Quitar tabla 1" }))
    fireEvent.click(screen.getByRole("button", { name: "Quitar tabla" }))
    expect(fold("Tabla 2").getAttribute("aria-expanded")).toBe("true")
    expect(fold("Tabla 1").getAttribute("aria-expanded")).toBe("false")
  })

  it("muestra cuánto va de las horas de la asignatura", () => {
    hours({ horas_docencia: "7.5", horas_practicas: "0" })
    const { container } = mount({ tabla: [{ fila: [{ acd: 4 }] }] }, {}, units)
    const bar = () => container.querySelector("[data-hours-budget]")?.textContent
    expect(bar()).toBe("ACD 4 de 7,5 · faltan 3,5")
    fireEvent.change(screen.getByLabelText("ACD, tabla 1, fila 1"), { target: { value: "7,5" } })
    expect(bar()).toBe("ACD 7,5 de 7,5 · completo")
    hours({})
  })

  it("la barra nombra cada meta con el título de su columna, también una que no es de horas", () => {
    hours({ horas_docencia: "7.5", creditos_asignatura: "3" })
    const named: DocumentNode = {
      ...units,
      content: [...units.content!.slice(0, 3), row(text("Total"), auto("suma", "horas_docencia"), { type: "tableCell", content: [{ type: "paragraph", content: [{ type: "auto", attrs: { kind: "suma", goal: "creditos_asignatura" } }] }] })],
    }
    const { container } = mount({ tabla: [{ fila: [{ acd: 4, ape: 1 }] }] }, {}, named)
    expect(container.querySelector("[data-hours-budget]")?.textContent).toBe("ACD 4 de 7,5 · faltan 3,5APE 1 de 3 · faltan 2")
    hours({})
  })

  it("la barra muestra cada validación que se pide mostrar: igual a, al menos y como máximo; las ocultas no salen", () => {
    hours({ horas_docencia: "4" })
    const sumWith = (check: unknown, refs: string): DocumentNode => ({ type: "tableCell", content: [{ type: "paragraph", content: [{ type: "auto", attrs: { kind: "suma", refs: [{ cells: [refs] }], check } as never }] }] })
    const checked: DocumentNode = {
      ...units,
      content: [
        ...units.content!.slice(0, 3),
        row(text("Total"), sumWith({ op: "igual", target: { kind: "dato", key: "horas_docencia" }, shown: true }, "acd"), sumWith({ op: "al_menos", target: { kind: "numero", value: 3 }, shown: true }, "ape")),
        row(text("Tope"), sumWith({ op: "como_maximo", target: { kind: "numero", value: 3 }, shown: true }, "acd"), sumWith({ op: "al_menos", target: { kind: "numero", value: 9 }, shown: false }, "ape")),
      ],
    }
    const { container } = mount({ tabla: [{ fila: [{ acd: 4, ape: 1 }] }] }, {}, checked)
    expect([...container.querySelectorAll("[data-hours-budget] li")].map((line) => line.textContent)).toEqual([
      "ACD 4 de 4 · completo",
      "APE 1 · mínimo 3 · faltan 2",
      "ACD 4 · máximo 3 · sobra 1",
    ])
    hours({})
  })

  it("la vista de lectura imprime una tabla por cada una escrita", () => {
    const { container } = render(<>{renderFreeText({ type: "paragraph", content: [{ type: "response", attrs: { kind: "tabla", options: [], value: two, table: units } as never }] })}</>)
    expect(container.querySelectorAll("table")).toHaveLength(2)
    expect(container.textContent).toContain("Total3,5")
  })
})
