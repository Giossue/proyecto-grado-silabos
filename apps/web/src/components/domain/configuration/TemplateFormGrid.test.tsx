import { act, fireEvent, render, screen, within } from "@testing-library/react"
import type { Editor } from "@tiptap/core"
import { CellSelection } from "@tiptap/pm/tables"
import { useState } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { TemplateFormGrid } from "@/components/domain/configuration/TemplateFormGrid"
import { cellAnswer } from "@/components/domain/configuration/templateGrid"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

const cell = (text = ""): DocumentNode => ({ type: "tableCell", attrs: { colspan: 1, rowspan: 1, colwidth: null }, content: [{ type: "paragraph", ...(text ? { content: [{ type: "text", text }] } : {}) }] })
const grid = (...rows: string[][]): DocumentNode => ({ type: "table", content: rows.map((row) => ({ type: "tableRow", content: row.map(cell) })) })

const mount = (start: DocumentNode = grid(["Unidad", ""], ["Horas", ""])) => {
  const changed = vi.fn()
  const undo = vi.fn()
  const redo = vi.fn()
  const Harness = () => {
    const [table, setTable] = useState(start)
    return (
      <TemplateFormGrid
        table={table}
        label="Unidades"
        editable
        onTableChange={(next) => {
          changed(next)
          setTable(next)
        }}
        onUndo={undo}
        onRedo={redo}
      />
    )
  }
  const view = render(<Harness />)
  const dom = view.container.querySelector<HTMLElement & { editor: Editor }>(".ProseMirror")!
  const editor = dom.editor
  const positions = (): number[] => {
    const found: number[] = []
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === "tableCell") found.push(pos)
    })
    return found
  }
  const choose = (from: number, to = from): void => {
    act(() => {
      fireEvent.focus(dom)
      const [first, last] = [positions()[from]!, positions()[to]!]
      if (from === to) editor.commands.setTextSelection(first + 2)
      else editor.view.dispatch(editor.state.tr.setSelection(CellSelection.create(editor.state.doc, first, last) as never))
    })
  }
  const last = (): DocumentNode => changed.mock.lastCall![0] as DocumentNode
  const cells = (): DocumentNode[] => last().content!.flatMap((row) => row.content!)
  const answerAt = (index: number) => {
    const node = editor.state.doc.nodeAt(positions()[index]!)!
    return cellAnswer(node)
  }
  return { ...view, changed, undo, redo, editor, dom, choose, last, cells, answerAt, positions }
}
const button = (name: string): HTMLButtonElement => screen.getByRole<HTMLButtonElement>("button", { name })
const radio = (name: string): HTMLElement => screen.getByRole("radio", { name })
const pick = (element: HTMLElement): void => act(() => void fireEvent.click(element))
const menu = async (trigger: string, item: string): Promise<void> => {
  await act(async () => void fireEvent.keyDown(button(trigger), { key: "Enter" }))
  await act(async () => void fireEvent.click(screen.getByRole("menuitem", { name: item })))
}

describe("La cuadrícula de una «Tabla»", () => {
  beforeEach(() => {
    document.elementFromPoint = () => null
    Range.prototype.getClientRects = () => [] as unknown as DOMRectList
    Range.prototype.getBoundingClientRect = () => new DOMRect()
    Object.defineProperty(Text.prototype, "getClientRects", { value: () => [], configurable: true })
  })
  afterEach(() => vi.restoreAllMocks())

  it("se escribe dentro de cada celda y avisa del cambio", () => {
    const { editor, choose, cells } = mount()
    choose(1)
    act(() => void editor.commands.insertContent("Uno"))
    expect(cells()[1]!.content).toEqual([{ type: "paragraph", content: [{ type: "text", text: "Uno" }] }])
    expect(cells()[0]!.content).toEqual([{ type: "paragraph", content: [{ type: "text", text: "Unidad" }] }])
  })

  it("«Combinar» une las celdas elegidas y «Dividir» las separa", () => {
    const { choose, last, editor } = mount(grid(["Unidad", "Nombre"], ["", ""]))
    expect(button("Combinar").disabled).toBe(true)
    choose(0, 1)
    pick(button("Combinar"))
    expect(last().content![0]!.content).toHaveLength(1)
    expect(last().content![0]!.content![0]!.attrs).toMatchObject({ colspan: 2, rowspan: 1 })
    act(() => void editor.commands.setTextSelection(3))
    pick(button("Dividir"))
    expect(last().content![0]!.content).toHaveLength(2)
  })

  it("«Fila» y «Columna» agregan y quitan, sin dejar la tabla vacía", async () => {
    const { choose, last } = mount(grid(["Uno"]))
    choose(0)
    await menu("Fila", "Agregar abajo")
    expect(last().content).toHaveLength(2)
    await menu("Columna", "Agregar a la derecha")
    expect(last().content!.map((row) => row.content!.length)).toEqual([2, 2])
    await menu("Columna", "Quitar")
    await menu("Fila", "Quitar")
    expect(last().content!.map((row) => row.content!.length)).toEqual([1])
    await act(async () => void fireEvent.keyDown(button("Fila"), { key: "Enter" }))
    expect(screen.getByRole("menuitem", { name: "Quitar" }).getAttribute("aria-disabled")).toBe("true")
  })

  it("«Color» y «Alinear» cambian las celdas elegidas", async () => {
    const { choose, cells } = mount()
    choose(0, 1)
    await menu("Color", "Celeste")
    await menu("Alinear", "Centro")
    expect(cells().map((item) => [item.attrs!.backgroundColor, item.attrs!.bold, item.attrs!.textAlign])).toEqual([["#C3D4EA", null, "center"], ["#C3D4EA", null, "center"], [null, null, null], [null, null, null]])
  })

  it("no ofrece qué lleva la celda hasta elegir una", () => {
    const { container, choose } = mount()
    expect(container.querySelector("[data-grid-cell]")).toBeNull()
    expect(container.querySelector("[data-grid-hint]")!.textContent).toBe("Pulse una celda para escribir en ella o elegir qué lleva")
    choose(1)
    expect(container.querySelector("[data-grid-cell]")!.textContent).toContain("Celda elegida")
    expect(radio("Texto fijo").getAttribute("aria-checked")).toBe("true")
  })

  it("«Lo llena el docente» pone una respuesta con su propia clave, con tipo, ayuda y si es obligatoria", () => {
    const { choose, answerAt, container } = mount()
    choose(1)
    pick(radio("Lo llena el docente"))
    const key = answerAt(1)!.id
    expect(answerAt(1)).toMatchObject({ kind: "texto", singleLine: true })
    expect(key).toMatch(/^celda_[a-z0-9]{8}$/)
    expect(container.querySelector(".document-response")!.textContent).toBe("Respuesta corta")

    const panel = within(container.querySelector<HTMLElement>("[data-grid-cell]")!)
    act(() => void fireEvent.change(panel.getByLabelText("Tipo de respuesta"), { target: { value: "parrafo" } }))
    act(() => void fireEvent.change(panel.getByLabelText("Ayuda para el docente"), { target: { value: "Tema(s): Subtemas" } }))
    pick(panel.getByLabelText("Obligatoria"))
    expect(answerAt(1)).toMatchObject({ id: key, kind: "texto", help: "Tema(s): Subtemas", required: false })
    expect(container.querySelector(".document-response")!.textContent).toBe("Párrafo")

    pick(radio("Texto fijo"))
    expect(answerAt(1)).toBeNull()
  })

  it("un número pregunta si lleva decimales y las opciones se escriben en la celda", () => {
    const { choose, answerAt, container } = mount()
    choose(1)
    pick(radio("Lo llena el docente"))
    const panel = within(container.querySelector<HTMLElement>("[data-grid-cell]")!)
    act(() => void fireEvent.change(panel.getByLabelText("Tipo de respuesta"), { target: { value: "numero" } }))
    pick(panel.getByLabelText("Con decimales"))
    expect(answerAt(1)).toMatchObject({ kind: "numero", decimals: true })
    act(() => void fireEvent.change(panel.getByLabelText("Tipo de respuesta"), { target: { value: "desplegable" } }))
    expect(answerAt(1)).toMatchObject({ kind: "una", display: "desplegable", options: [{ const: "o1", title: "Opción 1" }] })
    expect(panel.queryByLabelText("Con decimales")).toBeNull()
  })

  it("varias celdas elegidas cambian a la vez, cada una con su clave", () => {
    const { choose, answerAt, container } = mount(grid(["", "", ""]))
    choose(0, 2)
    expect(container.querySelector("[data-grid-cell]")!.textContent).toContain("3 celdas elegidas")
    pick(radio("Lo llena el docente"))
    const keys = [0, 1, 2].map((index) => answerAt(index)!.id)
    expect(new Set(keys).size).toBe(3)
  })

  it("una celda que llena el docente no admite otro texto, y una copiada toma otra clave", () => {
    const { choose, answerAt, editor, positions } = mount(grid(["", ""]))
    choose(0)
    pick(radio("Lo llena el docente"))
    const key = answerAt(0)!.id
    act(() => void editor.commands.insertContentAt(positions()[0]! + 2, "colado"))
    expect(editor.state.doc.nodeAt(positions()[0]!)!.textContent).toBe("")
    act(() => {
      const copy = editor.state.doc.nodeAt(positions()[0]!)!
      editor.view.dispatch(editor.state.tr.replaceWith(positions()[1]! + 1, positions()[1]! + 3, copy.content))
    })
    expect(answerAt(0)!.id).toBe(key)
    expect(answerAt(1)!.id).not.toBe(key)
  })

  it("una fila puede repetirse: un solo interruptor, que guarda su propia clave", () => {
    const { choose, last, container } = mount(grid(["Autor", "Año"], ["", ""]))
    choose(2)
    const row = within(container.querySelector<HTMLElement>("[data-grid-row]")!)
    pick(row.getByLabelText("El docente puede agregar más filas como esta"))
    const repeat = () => last().content![1]!.attrs!.repeat as { id: string }
    expect(repeat()).toEqual({ id: expect.stringMatching(/^fila_[a-z0-9]{8}$/) })
    expect(last().content![0]!.attrs?.repeat ?? null).toBeNull()
    expect(container.querySelectorAll("tr[data-repeat]")).toHaveLength(1)
    expect(container.querySelector("[data-grid-row] input")).toBeNull()

    pick(row.getByLabelText("El docente puede agregar más filas como esta"))
    expect(last().content![1]!.attrs?.repeat ?? null).toBeNull()
  })

  it("una fila combinada con la de abajo no puede repetirse, y con varias filas elegidas no se ofrece", () => {
    const { choose, container, editor } = mount(grid(["A", "B"], ["C", "D"], ["E", "F"]))
    choose(0, 2)
    expect(container.querySelector("[data-grid-row]")).toBeNull()
    pick(button("Combinar"))
    act(() => void editor.commands.setTextSelection(editor.state.doc.content.size - 4))
    expect(within(container.querySelector<HTMLElement>("[data-grid-row]")!).getByRole<HTMLButtonElement>("switch").disabled).toBe(false)
    choose(1)
    const row = within(container.querySelector<HTMLElement>("[data-grid-row]")!)
    expect(row.getByRole<HTMLButtonElement>("switch").disabled).toBe(true)
    expect(row.getByText("Separe primero las celdas que se combinan con la fila de abajo")).toBeTruthy()
  })

  it("una fila copiada toma otra clave", () => {
    const { choose, last, editor, container } = mount(grid(["A"], ["B"]))
    choose(1)
    pick(within(container.querySelector<HTMLElement>("[data-grid-cell]")!).getByLabelText("El docente puede agregar más filas como esta"))
    act(() => {
      const table = editor.state.doc.firstChild!
      editor.view.dispatch(editor.state.tr.insert(table.nodeSize - 1, table.child(1)))
    })
    const keys = last().content!.map((row) => (row.attrs?.repeat as { id: string } | null | undefined)?.id ?? null)
    expect(keys[0]).toBeNull()
    expect(new Set(keys).size).toBe(3)
  })

  describe("con «=»", () => {
    const options = () => screen.queryAllByRole("option").map((option) => option.textContent)
    const type = ({ editor }: ReturnType<typeof mount>, text: string): void => act(() => void editor.commands.insertContent(text))
    const press = ({ dom }: ReturnType<typeof mount>, key: string): void => act(() => void fireEvent.keyDown(dom, { key }))
    const inside = ({ cells }: ReturnType<typeof mount>, index: number) => cells()[index]!.content

    it("ofrece las sumas y la numeración, y Enter pone la elegida", () => {
      const view = mount()
      view.choose(3)
      expect(options()).toEqual([])
      expect(screen.getByText("Escriba = en la celda para sumar o numerar")).toBeTruthy()
      type(view, "=")
      expect(options()).toEqual(["Suma", "Suma ACD", "Suma APE", "Suma AA", "1, 2, 3…"])
      press(view, "ArrowDown")
      expect(screen.getByRole("option", { name: "Suma ACD" }).getAttribute("aria-selected")).toBe("true")
      press(view, "Enter")
      expect(inside(view, 3)).toEqual([{ type: "paragraph", content: [{ type: "auto", attrs: { kind: "suma", goal: "horas_docencia" } }] }])
      expect(view.dom.textContent).toContain("= Suma ACD")
      expect(options()).toEqual([])
      expect(radio("Texto fijo").getAttribute("aria-checked")).toBe("true")
      expect(screen.queryByRole("radio", { name: "Se llena solo" })).toBeNull()
    })

    it("se filtra al escribir, con o sin mayúsculas, y se elige con el ratón", () => {
      const view = mount()
      view.choose(3)
      type(view, "=SUMA a")
      expect(options()).toEqual(["Suma ACD", "Suma APE", "Suma AA"])
      act(() => view.editor.commands.setTextSelection(view.positions()[3]! + 2) as never)
      pick(screen.getByRole("option", { name: "Suma AA" }))
      expect(inside(view, 3)![0]!.content).toEqual([{ type: "auto", attrs: { kind: "suma", goal: "horas_autonomas" } }])
    })

    it("«número» también encuentra la numeración", () => {
      const view = mount()
      view.choose(3)
      type(view, "=núm")
      expect(options()).toEqual(["1, 2, 3…"])
    })

    it("Escape cierra la lista y deja el texto; un texto cualquiera no la abre", () => {
      const view = mount()
      view.choose(3)
      type(view, "=")
      press(view, "Escape")
      expect(options()).toEqual([])
      expect(inside(view, 3)).toEqual([{ type: "paragraph", content: [{ type: "text", text: "=" }] }])
      view.choose(1)
      type(view, "a = b")
      expect(options()).toEqual([])
    })

    it("al pulsar la que ya está se puede cambiar", () => {
      const view = mount()
      view.choose(3)
      type(view, "=")
      press(view, "Enter")
      pick(view.dom.querySelector<HTMLElement>("[data-auto]")!)
      expect(options()).toHaveLength(5)
      pick(screen.getByRole("option", { name: "1, 2, 3…" }))
      expect(inside(view, 3)![0]!.content).toEqual([{ type: "auto", attrs: { kind: "numero", goal: null } }])
      expect(options()).toEqual([])
    })
  })

  it("una fila de libros puede buscarse en la biblioteca, si sus columnas son de libros", () => {
    const { choose, last } = mount(grid(["Autor", "Nota"], ["", ""]))
    const library = () => screen.queryByLabelText<HTMLButtonElement>("Se puede buscar en la biblioteca")
    choose(2)
    expect(library()).toBeNull()
    pick(screen.getByLabelText("El docente puede agregar más filas como esta"))
    expect(library()!.disabled).toBe(true)
    expect(screen.getByText("Para libros: ponga columnas como Autor, Título, Año o ISBN")).toBeTruthy()
    pick(radio("Lo llena el docente"))
    expect(library()!.disabled).toBe(false)
    const key = (last().content![1]!.attrs!.repeat as { id: string }).id
    pick(library()!)
    expect(last().content![1]!.attrs!.repeat).toEqual({ id: key, library: true })
    pick(library()!)
    expect(last().content![1]!.attrs!.repeat).toEqual({ id: key })
  })

  it("la tabla entera puede repetirse, con un solo interruptor", () => {
    const { last, container } = mount()
    const toggle = (): void => pick(screen.getByLabelText("El docente puede agregar más tablas como esta"))
    toggle()
    expect(last().attrs!.repeat).toEqual({ id: expect.stringMatching(/^tabla_[a-z0-9]{8}$/) })
    expect(container.querySelector(".template-grid")!.hasAttribute("data-repeat")).toBe(true)
    expect(container.querySelector("[data-grid-cell]")).toBeNull()
    toggle()
    expect(last().attrs?.repeat ?? null).toBeNull()
  })

  it("Ctrl+Z y Ctrl+Y deshacen y rehacen en el formulario", () => {
    const { dom, undo, redo } = mount()
    fireEvent.keyDown(dom, { key: "z", ctrlKey: true })
    fireEvent.keyDown(dom, { key: "y", ctrlKey: true })
    expect([undo.mock.calls.length, redo.mock.calls.length]).toEqual([1, 1])
  })

  it("Word no recibe lo que se escribe en ella", () => {
    const { dom } = mount()
    expect(dom.closest("[data-editor-ui-surface]")).not.toBeNull()
  })
})
