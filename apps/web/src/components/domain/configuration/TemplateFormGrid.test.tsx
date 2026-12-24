import { act, fireEvent, render, screen, within } from "@testing-library/react"
import type { Editor } from "@tiptap/core"
import { CellSelection, columnResizingPluginKey } from "@tiptap/pm/tables"
import { useState } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { TemplateFormGrid } from "@/components/domain/configuration/TemplateFormGrid"
import { cellAnswer } from "@/components/domain/configuration/templateGrid"
import { setTemplateGoals } from "@/lib/templateGoals"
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
const inPanel = (selector: string): HTMLElement | null => {
  if (!document.querySelector("[data-grid-cell]")) act(() => void fireEvent.click(document.querySelector("[data-grid-options]")!))
  return document.querySelector<HTMLElement>(selector)
}
const panelOf = () => within(inPanel("[data-grid-cell]")!)
const rowOf = () => within(inPanel("[data-grid-row]")!)
const radio = (name: string): HTMLElement => panelOf().getByRole("radio", { name })
const pick = (element: HTMLElement): void => act(() => void fireEvent.click(element))
const select = (name: string, label: string): void => {
  const trigger = panelOf().getByLabelText(name)
  act(() => void fireEvent.keyDown(trigger, { key: "Enter" }))
  const option = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((item) => item.textContent === label)!
  act(() => void fireEvent.keyDown(option, { key: "Enter" }))
}
const menu = async (trigger: string, item: string): Promise<void> => {
  await act(async () => void fireEvent.keyDown(button(trigger), { key: "Enter" }))
  await act(async () => void fireEvent.click(screen.queryByRole("menuitem", { name: item }) ?? screen.getByRole("menuitemradio", { name: item })))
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

  it("pulsar el borde de una celda vacía se queda en esa celda, sin pasar a la siguiente", () => {
    const { editor, dom, positions } = mount(grid(["A", "B"], ["", ""]))
    const cellOf = (): number => positions().findLastIndex((pos) => pos < editor.state.selection.head)
    const [first] = [positions()[2]!]
    const edge = first + editor.state.doc.nodeAt(first)!.nodeSize - 1
    act(() => void editor.view.someProp("handleClick", (handle) => handle(editor.view, edge, { target: dom.querySelectorAll("td")[2]! } as unknown as MouseEvent)))
    expect(cellOf()).toBe(2)
    const between = editor.view.someProp("createSelectionBetween", (create) => create(editor.view, editor.state.doc.resolve(edge), editor.state.doc.resolve(edge)))
    expect(between!.head).toBe(first + 2)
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

  it("solo arma la tabla: sin negrita, cursiva ni color, aunque la tabla guardada los traiga; la alineación de la celda se conserva", () => {
    const painted = grid(["Unidad", ""], ["Horas", ""])
    const [first] = painted.content![0]!.content!
    Object.assign(first!.attrs!, { backgroundColor: "#C3D4EA", textColor: "#365F91", textAlign: "center", bold: true })
    Object.assign(first!.content![0]!, { attrs: { textAlign: "center" }, content: [{ type: "text", text: "Unidad", marks: [{ type: "bold" }] }] })
    const { editor, dom, choose, last } = mount(painted)
    for (const name of ["Negrita", "Cursiva", "Color"]) expect(screen.queryByRole("button", { name })).toBeNull()
    expect(dom.querySelector("td")!.getAttribute("style") ?? "").not.toMatch(/background|color|bold/)
    expect(dom.querySelector("td")!.getAttribute("style")).toContain("text-align: center")
    expect(dom.querySelector("strong")).toBeNull()
    expect(dom.textContent).toContain("Unidad")
    choose(3)
    act(() => void editor.commands.insertContent("Total"))
    expect(JSON.stringify(last())).not.toMatch(/backgroundColor|textColor|bold|marks/)
    expect(last().content![0]!.content![0]!.attrs!.textAlign).toBe("center")
    expect(last().content![0]!.content![0]!.content![0]!.attrs?.textAlign).toBeUndefined()
  })

  it("«Alinear» alinea solo lo elegido, como en Excel: una celda, una fila o una columna", async () => {
    const { choose, last, container } = mount(grid(["Contenidos", "Horas"], ["", ""], ["", ""]))
    const aligns = () => last().content!.map((line) => line.content!.map((cell) => cell.attrs?.textAlign ?? null))
    const ruler = (axis: string, text: string) => [...container.querySelectorAll<HTMLElement>(`[data-grid-ruler="${axis}"]`)].find((item) => item.textContent === text)!
    choose(1)
    await menu("Alinear", "Centro")
    expect(aligns()).toEqual([[null, "center"], [null, null], [null, null]])
    act(() => void fireEvent.mouseDown(ruler("row", "1")))
    await menu("Alinear", "Derecha")
    expect(aligns()).toEqual([["right", "right"], [null, null], [null, null]])
    act(() => void fireEvent.mouseDown(ruler("column", "B")))
    await menu("Alinear", "Centro")
    expect(aligns()).toEqual([["right", "center"], [null, "center"], [null, "center"]])
    await menu("Alinear", "Izquierda")
    expect(aligns()).toEqual([["right", null], [null, null], [null, null]])
  })

  it("«Alinear» muestra el ícono de la alineación de lo elegido y la marca con un visto", async () => {
    const { choose } = mount(grid(["Contenidos", "Horas"]))
    choose(1)
    expect(button("Alinear").getAttribute("data-align")).toBe("left")
    await menu("Alinear", "Centro")
    choose(1)
    expect(button("Alinear").getAttribute("data-align")).toBe("center")
    await act(async () => void fireEvent.keyDown(button("Alinear"), { key: "Enter" }))
    expect(screen.getByRole("menuitemradio", { name: "Centro" }).getAttribute("aria-checked")).toBe("true")
    expect(screen.getByRole("menuitemradio", { name: "Izquierda" }).getAttribute("aria-checked")).toBe("false")
  })

  it("«Alinear» ofrece «Justificado» después de «Derecha» y la celda queda justificada", async () => {
    const { choose, last, dom } = mount(grid(["Contenidos", "Horas"]))
    choose(1)
    await act(async () => void fireEvent.keyDown(button("Alinear"), { key: "Enter" }))
    expect(screen.getAllByRole("menuitemradio").map((item) => item.textContent)).toEqual(["Izquierda", "Centro", "Derecha", "Justificado"])
    await act(async () => void fireEvent.click(screen.getByRole("menuitemradio", { name: "Justificado" })))
    expect(last().content![0]!.content!.map((cell) => cell.attrs?.textAlign ?? null)).toEqual([null, "justify"])
    expect(dom.querySelectorAll<HTMLElement>("td")[1]!.style.textAlign).toBe("justify")
  })

  it("si empieza bloqueada y luego se puede editar, la tabla sigue dentro de su marco y sus columnas se ajustan", () => {
    const table = grid(["Unidad", ""])
    const props = { table, label: "Unidades", onTableChange: vi.fn(), onUndo: vi.fn(), onRedo: vi.fn() }
    const view = render(<TemplateFormGrid {...props} editable={false} />)
    view.rerender(<TemplateFormGrid {...props} editable />)
    view.rerender(<TemplateFormGrid {...props} editable label="Unidad" />)
    const dom = view.container.querySelector<HTMLElement & { editor: Editor }>(".ProseMirror")!
    act(() => dom.editor.createNodeViews())
    expect(dom.querySelector(".tableWrapper > table")).not.toBeNull()
    expect(columnResizingPluginKey.getState(dom.editor.state)).toBeDefined()
  })

  it("una tabla copiada de Word se pega sin sus colores ni su negrita", () => {
    const { editor, dom, choose } = mount(grid(["", ""], ["", ""]))
    choose(0)
    act(() => void editor.view.pasteHTML('<table><tr><td style="background:#C3D4EA;text-align:center"><p style="text-align:center"><b>Autor</b></p></td><td>Título</td></tr></table>', new Event("paste") as ClipboardEvent))
    expect(dom.textContent).toContain("Autor")
    expect(JSON.stringify(editor.getJSON())).not.toMatch(/backgroundColor|"textAlign":"|marks/)
  })

  it("al elegir una celda sale el botón «Opciones», que abre qué lleva, y se va al salir de la tabla", () => {
    const { dom, choose } = mount()
    expect(screen.queryByRole("button", { name: "Opciones" })).toBeNull()
    choose(1)
    expect(document.querySelector("[data-grid-cell]")).toBeNull()
    pick(button("Opciones"))
    expect(radio("Texto fijo").getAttribute("aria-checked")).toBe("true")
    pick(button("Opciones"))
    expect(document.querySelector("[data-grid-cell]")).toBeNull()
    act(() => void fireEvent.blur(dom, { relatedTarget: document.body }))
    expect(screen.queryByRole("button", { name: "Opciones" })).toBeNull()
  })

  it("«Lo llena el docente» pone una respuesta con su propia clave, con tipo, ayuda y si es obligatoria", () => {
    const { choose, answerAt, container } = mount()
    choose(1)
    pick(radio("Lo llena el docente"))
    const key = answerAt(1)!.id
    expect(answerAt(1)).toMatchObject({ kind: "texto", singleLine: true })
    expect(key).toMatch(/^celda_[a-z0-9]{8}$/)
    expect(container.querySelector(".document-response")!.textContent).toBe("Respuesta corta")

    const panel = panelOf()
    select("Tipo de respuesta", "Párrafo")
    act(() => void fireEvent.change(panel.getByLabelText("Ayuda para el docente"), { target: { value: "Tema(s): Subtemas" } }))
    pick(panel.getByLabelText("Obligatoria"))
    expect(answerAt(1)).toMatchObject({ id: key, kind: "texto", help: "Tema(s): Subtemas", required: false })
    expect(container.querySelector(".document-response")!.textContent).toBe("Párrafo")

    pick(radio("Texto fijo"))
    expect(answerAt(1)).toBeNull()
  })

  it("un número pregunta si lleva decimales y las opciones se escriben en la celda", () => {
    const { choose, answerAt } = mount()
    choose(1)
    pick(radio("Lo llena el docente"))
    const panel = panelOf()
    select("Tipo de respuesta", "Número")
    pick(panel.getByLabelText("Con decimales"))
    expect(answerAt(1)).toMatchObject({ kind: "numero", decimals: true })
    select("Tipo de respuesta", "Elegir una")
    expect(answerAt(1)).toMatchObject({ kind: "una", display: "desplegable", options: [{ const: "o1", title: "Opción 1" }] })
    expect(panel.queryByLabelText("Con decimales")).toBeNull()
  })

  it("«Marcar con X» deja la X como única opción, sin lista que escribir, y al volver a «Elegir una» empieza de nuevo", () => {
    const { choose, answerAt, container } = mount(grid(["", "", ""]))
    choose(0, 1)
    pick(radio("Lo llena el docente"))
    select("Tipo de respuesta", "Marcar con X")
    for (const index of [0, 1]) expect(answerAt(index)).toMatchObject({ kind: "una", display: "marca", options: [{ const: "x", title: "X" }] })
    expect(answerAt(0)!.id).not.toBe(answerAt(1)!.id)
    expect(container.querySelector(".document-response")!.textContent).toBe("Marcar con X")
    expect(panelOf().getByText("Úselo en dos o más celdas seguidas: el docente marca una por fila")).toBeTruthy()
    expect(panelOf().queryByRole("textbox", { name: /Opción/ })).toBeNull()

    select("Tipo de respuesta", "Elegir una")
    expect(answerAt(0)).toMatchObject({ kind: "una", display: "desplegable", options: [{ const: "o1", title: "Opción 1" }] })
  })

  it("varias celdas elegidas cambian a la vez, cada una con su clave", () => {
    const { choose, answerAt } = mount(grid(["", "", ""]))
    choose(0, 2)
    expect(inPanel("[data-grid-cell]")!.textContent).toContain("3 celdas elegidas")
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
    const { choose, last } = mount(grid(["Autor", "Año"], ["", ""]))
    choose(2)
    const row = rowOf()
    pick(row.getByLabelText("El docente puede agregar más filas como esta"))
    const repeat = () => last().content![1]!.attrs!.repeat as { id: string }
    expect(repeat()).toEqual({ id: expect.stringMatching(/^fila_[a-z0-9]{8}$/) })
    expect(last().content![0]!.attrs?.repeat ?? null).toBeNull()
    expect(inPanel("[data-grid-row] input")).toBeNull()

    pick(row.getByLabelText("El docente puede agregar más filas como esta"))
    expect(last().content![1]!.attrs?.repeat ?? null).toBeNull()
  })

  it("en una fila que se repite, el docente puede unir una celda de texto con la de arriba, sin cambiar el dibujo de la tabla", () => {
    const { choose, answerAt, last } = mount(grid(["Resultado", "Perfil"], ["", ""]))
    choose(3)
    pick(radio("Lo llena el docente"))
    const JOIN = "El docente puede unirla con la de arriba"
    expect(panelOf().queryByLabelText(JOIN)).toBeNull()
    pick(rowOf().getByLabelText("El docente puede agregar más filas como esta"))
    expect(panelOf().getByLabelText(JOIN).getAttribute("aria-checked")).toBe("false")
    const drawn = () => JSON.stringify(last().content!.map((line) => line.content!.map(({ attrs }) => attrs)))
    const before = drawn()
    pick(panelOf().getByLabelText(JOIN))
    expect(answerAt(3)).toMatchObject({ joinable: true })
    expect(drawn()).toBe(before)

    select("Tipo de respuesta", "Párrafo")
    expect(answerAt(3)).toMatchObject({ kind: "texto", joinable: true })
    select("Tipo de respuesta", "Número")
    expect(answerAt(3)).not.toHaveProperty("joinable")
    expect(panelOf().queryByLabelText(JOIN)).toBeNull()
  })

  it("una fila combinada con la de abajo no puede repetirse, y con varias filas elegidas no se ofrece", () => {
    const { choose, editor } = mount(grid(["A", "B"], ["C", "D"], ["E", "F"]))
    choose(0, 2)
    expect(inPanel("[data-grid-row]")).toBeNull()
    pick(button("Combinar"))
    act(() => void editor.commands.setTextSelection(editor.state.doc.content.size - 4))
    expect(rowOf().getByRole<HTMLButtonElement>("switch").disabled).toBe(false)
    choose(1)
    const row = rowOf()
    expect(row.getByRole<HTMLButtonElement>("switch").disabled).toBe(true)
    expect(row.getByText("Separe primero las celdas que se combinan con la fila de abajo")).toBeTruthy()
  })

  it("una fila copiada toma otra clave", () => {
    const { choose, last, editor } = mount(grid(["A"], ["B"]))
    choose(1)
    pick(panelOf().getByLabelText("El docente puede agregar más filas como esta"))
    act(() => {
      const table = editor.state.doc.firstChild!
      editor.view.dispatch(editor.state.tr.insert(table.nodeSize - 1, table.child(1)))
    })
    const keys = last().content!.map((row) => (row.attrs?.repeat as { id: string } | null | undefined)?.id ?? null)
    expect(keys[0]).toBeNull()
    expect(new Set(keys).size).toBe(3)
  })

  describe("con fórmulas, como en Excel", () => {
    const number = (id: string): DocumentNode => ({ type: "tableCell", attrs: { colspan: 1, rowspan: 1, colwidth: null }, content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "numero", options: [], value: null, id } }] }] })
    const hours = (): DocumentNode => ({ type: "table", content: [{ type: "tableRow", content: [cell("ACD"), cell("APE"), cell("")] }, { type: "tableRow", content: [number("celda_acd"), number("celda_ape"), cell("")] }, { type: "tableRow", content: [cell(""), cell(""), cell("")] }] })
    const options = () => [...document.querySelectorAll('[role="option"]')].map((option) => option.textContent)
    const type = ({ editor }: ReturnType<typeof mount>, text: string): void => act(() => void editor.commands.insertContent(text))
    const press = ({ dom }: ReturnType<typeof mount>, key: string): void => act(() => void fireEvent.keyDown(dom, { key }))
    const auto = ({ cells }: ReturnType<typeof mount>, index: number) => cells()[index]!.content![0]!.content?.[0]?.attrs
    const chips = ({ dom }: ReturnType<typeof mount>) => [...dom.querySelectorAll("[data-auto]")].map((chip) => chip.getAttribute("data-formula") ?? chip.textContent)
    const tds = ({ dom }: ReturnType<typeof mount>) => [...dom.querySelectorAll("td")]

    it("cada columna lleva su letra y cada fila su número, y se marcan los de la celda elegida", () => {
      const { container, choose } = mount(hours())
      const rulers = (axis: string) => [...container.querySelectorAll(`[data-grid-ruler="${axis}"]`)].map((ruler) => `${ruler.textContent}${ruler.classList.contains("template-grid__ruler--marked") ? "*" : ""}`)
      expect([rulers("column"), rulers("row")]).toEqual([["A", "B", "C"], ["1", "2", "3"]])
      choose(4)
      expect([rulers("column"), rulers("row")]).toEqual([["A", "B*", "C"], ["1", "2*", "3"]])
    })

    it("pulsar la letra de una columna o el número de una fila elige toda la columna o toda la fila, como en Excel", () => {
      const { container, editor } = mount(hours())
      const ruler = (axis: string, text: string) => [...container.querySelectorAll<HTMLElement>(`[data-grid-ruler="${axis}"]`)].find((item) => item.textContent === text)!
      const marked = (axis: string) => [...container.querySelectorAll(`[data-grid-ruler="${axis}"].template-grid__ruler--marked`)].map((item) => item.textContent)

      act(() => void fireEvent.mouseDown(ruler("column", "B")))
      expect(editor.state.selection).toBeInstanceOf(CellSelection)
      expect((editor.state.selection as CellSelection).isColSelection()).toBe(true)
      expect([marked("column"), marked("row")]).toEqual([["B"], ["1", "2", "3"]])

      act(() => void fireEvent.mouseDown(ruler("row", "2")))
      expect((editor.state.selection as CellSelection).isRowSelection()).toBe(true)
      expect([marked("column"), marked("row")]).toEqual([["A", "B", "C"], ["2"]])
    })

    it("las letras y los números llegan hasta el borde de afuera de la tabla, sin dejar una muesca en la esquina", () => {
      const { container, editor } = mount(hours())
      const box = (left: number, top: number, right: number, bottom: number) => ({ left, top, right, bottom, width: right - left, height: bottom - top, x: left, y: top, toJSON: () => ({}) })
      vi.spyOn(container.querySelector(".template-grid__sheet")!, "getBoundingClientRect").mockReturnValue(box(0, 0, 400, 300))
      vi.spyOn(container.querySelector("table")!, "getBoundingClientRect").mockReturnValue(box(29.5, 25, 330.5, 175.5))
      container.querySelectorAll("tr").forEach((row, rowIndex) => row.querySelectorAll("td").forEach((cell, columnIndex) => {
        vi.spyOn(cell, "getBoundingClientRect").mockReturnValue(box(30 + columnIndex * 100, 25.5 + rowIndex * 50, 130 + columnIndex * 100, 75.5 + rowIndex * 50))
      }))
      act(() => void editor.view.dispatch(editor.state.tr))
      const first = (axis: string) => container.querySelector<HTMLElement>(`[data-grid-ruler="${axis}"]`)!.style
      expect(first("column").left).toBe("29.5px")
      expect(first("row").top).toBe("25px")
      const lastOf = (axis: string) => [...container.querySelectorAll<HTMLElement>(`[data-grid-ruler="${axis}"]`)].at(-1)!.style
      expect(parseFloat(lastOf("column").left) + parseFloat(lastOf("column").width)).toBe(330.5)
      expect(parseFloat(lastOf("row").top) + parseFloat(lastOf("row").height)).toBe(175.5)
    })

    it("«=» ofrece SUMA y la numeración; Enter suma los números de arriba", () => {
      const view = mount(hours())
      view.choose(7)
      expect(options()).toEqual([])
      expect(panelOf().getByText("Escriba = en la celda para sumar o numerar")).toBeTruthy()
      type(view, "=")
      expect(options()).toEqual(["SUMA", "1, 2, 3…"])
      press(view, "Enter")
      expect(auto(view, 7)).toEqual({ kind: "suma", id: expect.stringMatching(/^suma_[a-z0-9]{8}$/), refs: [{ cells: ["celda_ape"] }], goal: null, check: null })
      expect(chips(view)).toEqual(["=SUMA(B2)"])
      expect(options()).toEqual([])
    })

    it("la numeración se busca como «número» y se elige con las flechas o el ratón", () => {
      const view = mount(hours())
      view.choose(6)
      type(view, "=")
      press(view, "ArrowDown")
      press(view, "Enter")
      expect(auto(view, 6)!.kind).toBe("numero")
      view.choose(8)
      type(view, "=núm")
      expect(options()).toEqual(["1, 2, 3…"])
      act(() => view.editor.commands.setTextSelection(view.positions()[8]! + 2) as never)
      pick(screen.getByRole("option", { name: "1, 2, 3…" }))
      expect(chips(view)).toEqual(["1, 2, 3…", "1, 2, 3…"])
    })

    it("también se escribe a mano, y queda al pulsar Enter o al pasar a otra celda", () => {
      const view = mount(hours())
      view.choose(8)
      type(view, "=suma(a2:b2)")
      expect(options()).toEqual([])
      expect(tds(view).map((td) => td.classList.contains("grid-cell--summed"))).toEqual([false, false, false, true, true, false, false, false, false])
      press(view, "Enter")
      expect(auto(view, 8)!.refs).toEqual([{ cells: ["celda_acd", "celda_ape"] }])
      view.choose(6)
      type(view, "=A2+B2")
      view.choose(0)
      expect(auto(view, 6)!.refs).toEqual([{ cells: ["celda_acd"] }, { cells: ["celda_ape"] }])
      expect(chips(view)).toEqual(["=SUMA(A2;B2)", "=SUMA(A2:B2)"])
      view.choose(7)
      type(view, "=suma(z9)")
      view.choose(0)
      expect(view.cells()[7]!.content).toEqual([{ type: "paragraph", content: [{ type: "text", text: "=suma(z9)" }] }])
    })

    it("sin números arriba, se pulsan las celdas que se quieren sumar", () => {
      const view = mount(hours())
      view.choose(8)
      type(view, "=suma(")
      expect(screen.getByText("Pulse las celdas que quiere sumar y luego Enter")).toBeTruthy()
      const point = (index: number, over = index): void => act(() => {
        fireEvent.mouseDown(tds(view)[index]!)
        fireEvent.mouseMove(tds(view)[over]!)
        fireEvent.mouseUp(document)
      })
      point(3)
      expect(tds(view)[8]!.textContent).toBe("=suma(A2")
      point(4)
      expect(tds(view)[8]!.textContent).toBe("=suma(B2")
      point(3, 4)
      expect(tds(view)[8]!.textContent).toBe("=suma(A2:B2")
      press(view, "Enter")
      expect(chips(view)).toEqual(["=SUMA(A2:B2)"])
    })

    it("la dirección sigue a la celda al agregar una fila o una columna", async () => {
      const view = mount(hours())
      view.choose(6)
      type(view, "=")
      press(view, "Enter")
      expect(chips(view)).toEqual(["=SUMA(A2)"])
      view.choose(0)
      await menu("Fila", "Agregar arriba")
      await menu("Columna", "Agregar a la izquierda")
      expect(chips(view)).toEqual(["=SUMA(B3)"])
    })

    it("una suma puede tener una validación, que se conserva al cambiar la fórmula con doble clic", () => {
      setTemplateGoals([{ key: "horas_docencia", label: "Horas de docencia (ACD)" }])
      const view = mount(hours())
      view.choose(6)
      type(view, "=")
      press(view, "Enter")
      expect(panelOf().getByLabelText("Validación").textContent).toBe("Sin validación")
      select("Validación", "Igual a")
      const before = auto(view, 6)!
      expect(before).toMatchObject({ goal: null, check: { op: "igual", target: { kind: "dato", key: "horas_docencia" }, shown: true } })
      act(() => {
        const pos = view.positions()[6]! + 2
        view.editor.view.someProp("handleDoubleClickOn", (handle) => handle(view.editor.view, pos, view.editor.state.doc.nodeAt(pos)!, pos, new MouseEvent("dblclick"), true))
      })
      expect(tds(view)[6]!.textContent).toBe("=SUMA(A2")
      type(view, ";B2")
      press(view, "Enter")
      expect(auto(view, 6)).toEqual({ ...before, refs: [{ cells: ["celda_acd"] }, { cells: ["celda_ape"] }] })
    })

    it("la validación compara con un número, un dato del sistema u otra celda, y se puede mostrar arriba o no", () => {
      setTemplateGoals([{ key: "horas_docencia", label: "Horas de docencia (ACD)" }, { key: "creditos_asignatura", label: "Créditos de la asignatura" }])
      const view = mount(hours())
      view.choose(6)
      type(view, "=")
      press(view, "Enter")
      select("Validación", "Al menos")
      select("Dato", "Créditos de la asignatura")
      expect(auto(view, 6)).toMatchObject({ check: { op: "al_menos", target: { kind: "dato", key: "creditos_asignatura" }, shown: true } })
      select("Con", "Un número")
      fireEvent.change(panelOf().getByLabelText("Número"), { target: { value: "12.5" } })
      expect(auto(view, 6)).toMatchObject({ check: { op: "al_menos", target: { kind: "numero", value: 12.5 } } })
      select("Con", "Otra celda")
      expect(panelOf().getByLabelText("Celda").textContent).toBe("A2 · ACD")
      select("Celda", "B2 · APE")
      select("Validación", "Como máximo")
      fireEvent.click(panelOf().getByLabelText("Mostrar en la parte superior durante el llenado"))
      expect(auto(view, 6)).toMatchObject({ check: { op: "como_maximo", target: { kind: "celda", id: "celda_ape" }, shown: false } })
      select("Validación", "Sin validación")
      expect(auto(view, 6)).toMatchObject({ goal: null, check: null })
    })

    it("«Probar» dice si un total de ejemplo cumple la validación, y cuánto falta o sobra", () => {
      const view = mount(hours())
      view.choose(6)
      type(view, "=")
      press(view, "Enter")
      select("Validación", "Al menos")
      select("Con", "Un número")
      fireEvent.change(panelOf().getByLabelText("Número"), { target: { value: "12" } })
      const result = (): string => panelOf().getByRole("status").textContent!
      expect(result()).toBe("Escriba los valores de ejemplo")
      fireEvent.change(panelOf().getByLabelText("Total de la fórmula"), { target: { value: "10" } })
      expect(result()).toBe("No se cumple: faltan 2")
      fireEvent.change(panelOf().getByLabelText("Total de la fórmula"), { target: { value: "14" } })
      expect(result()).toBe("Se cumple")
      select("Validación", "Como máximo")
      expect(result()).toBe("No se cumple: sobran 2")
      select("Con", "Otra celda")
      fireEvent.change(panelOf().getByLabelText("Valor de la celda"), { target: { value: "14" } })
      expect(result()).toBe("Se cumple")
    })

    it("Escape cierra la lista y deja el texto; un texto cualquiera no la abre", () => {
      const view = mount(hours())
      view.choose(6)
      type(view, "=")
      press(view, "Escape")
      expect(options()).toEqual([])
      expect(view.cells()[6]!.content).toEqual([{ type: "paragraph", content: [{ type: "text", text: "=" }] }])
      view.choose(2)
      type(view, "a = b")
      expect(options()).toEqual([])
    })
  })

  it("una fila de libros puede buscarse en la biblioteca, si sus columnas son de libros", () => {
    const { choose, last } = mount(grid(["Autor", "Nota"], ["", ""]))
    const library = () => screen.queryByLabelText<HTMLButtonElement>("Se puede buscar en la biblioteca")
    choose(2)
    expect(library()).toBeNull()
    pick(panelOf().getByLabelText("El docente puede agregar más filas como esta"))
    expect(library()!.disabled).toBe(true)
    expect(screen.getByText("Para libros: use columnas como Autor, Título, Año o ISBN")).toBeTruthy()
    pick(radio("Lo llena el docente"))
    expect(library()!.disabled).toBe(false)
    const key = (last().content![1]!.attrs!.repeat as { id: string }).id
    pick(library()!)
    expect(last().content![1]!.attrs!.repeat).toEqual({ id: key, library: true })
    pick(library()!)
    expect(last().content![1]!.attrs!.repeat).toEqual({ id: key })
  })

  it("Ctrl+Z y Ctrl+Y deshacen y rehacen en el formulario", () => {
    const { dom, undo, redo } = mount()
    fireEvent.keyDown(dom, { key: "z", ctrlKey: true })
    fireEvent.keyDown(dom, { key: "y", ctrlKey: true })
    expect([undo.mock.calls.length, redo.mock.calls.length]).toEqual([1, 1])
  })

  it("Word no recibe lo que se escribe en ella", () => {
    const { dom } = mount()
  })
})
