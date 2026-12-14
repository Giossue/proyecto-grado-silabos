import { act, fireEvent, render, screen, within } from "@testing-library/react"
import { createRef } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { SheetInventory, SheetSelection } from "@/components/domain/configuration/sheetReview"
import { TemplateDocumentEditor } from "@/components/domain/configuration/TemplateDocumentEditor"
import type { WordEditorHandle } from "@/components/domain/configuration/TemplateWordEditor"

type DoubleProps = { onChange: () => void; onBack?: (place: HTMLElement | "broken" | null) => void; onInventory?: (inventory: SheetInventory) => void; onSelection?: (selection: SheetSelection) => void; onPluginReady?: () => void; handleRef?: { current: WordEditorHandle | null } }

const double = vi.hoisted(() => ({ props: null as DoubleProps | null, handle: { exportDocument: vi.fn(), documentKey: vi.fn(), askInventory: vi.fn(), goTo: vi.fn(), redraw: vi.fn() } }))
vi.mock("next/dynamic", () => ({ default: () => (props: DoubleProps) => {
  double.props = props
  if (props.handleRef) props.handleRef.current = double.handle
  return <div data-word-double />
} }))

const cell = (id: string, repeat?: string) => ({
  type: "tableRow",
  ...(repeat ? { attrs: { repeat: { id: repeat } } } : {}),
  content: [{ type: "tableCell", attrs: { colspan: 1, rowspan: 1 }, content: [{ type: "paragraph", content: [{ type: "response", attrs: { id, kind: "texto", options: [], value: null } }] }] }],
})
const answer = (kind: string, id: string, extra: object = {}) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { id, kind, options: [], value: null, ...extra } }] }] })
const SECTIONS = [
  {
    id: "s1",
    key: "s1",
    title: "6. Unidades",
    orientation: "portrait",
    fields: [
      { id: "descripcion", key: "descripcion", label: "Descripción", quien_llena: "carrera", content: answer("texto", "descripcion") },
      { id: "unidades", key: "unidades", label: "Unidades curriculares", quien_llena: "carrera", content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "tabla", options: [], value: {}, table: { type: "table", content: [cell("tema", "fila")] } } }] }] } },
      { id: "extra", key: "extra", label: "Extra", quien_llena: "carrera", content: answer("texto", "extra") },
    ],
  },
] as never

const mount = () => {
  const handleRef = createRef<WordEditorHandle>()
  const view = render(<TemplateDocumentEditor templateId="oficial" sections={SECTIONS} onChange={vi.fn()} onSave={vi.fn()} onBack={vi.fn()} editorRef={handleRef} />)
  const frame = document.createElement("iframe")
  document.body.append(frame)
  const place = frame.contentDocument!.body.appendChild(frame.contentDocument!.createElement("ul"))
  act(() => double.props!.onBack!(place))
  return { view, place, frame }
}
const open = (place: HTMLElement) => fireEvent.click(place.querySelector("[data-sheet-structure]")!)
const inventory = (claves: string[]) => act(() => double.props!.onInventory!({ claves, tablas: [] }))

afterEach(() => {
  vi.clearAllMocks()
  document.body.replaceChildren()
})

describe("el panel «Estructura» del documento", () => {
  it("se abre con el botón de la barra del editor, pide la revisión y se cierra", () => {
    const { place } = mount()
    expect(screen.queryByRole("complementary", { name: "Estructura del documento" })).toBeNull()

    open(place)
    expect(screen.getByRole("complementary", { name: "Estructura del documento" })).toBeTruthy()
    expect(double.handle.askInventory).toHaveBeenCalled()
    expect(place.querySelector("[data-sheet-structure]")!.getAttribute("aria-pressed")).toBe("true")

    fireEvent.click(screen.getByRole("button", { name: "Cerrar" }))
    expect(screen.queryByRole("complementary", { name: "Estructura del documento" })).toBeNull()
  })

  it("dice qué preguntas faltan en la hoja y qué campos ya no existen en el formulario", () => {
    const { place } = mount()
    open(place)
    expect(screen.getByText("Revisando el documento…")).toBeTruthy()

    inventory(["formulario:descripcion", "formulario:unidades/tema", "formulario:borrada"])
    const review = document.querySelector<HTMLElement>("[data-sheet-review]")!
    expect(within(review).getByText("Sin poner en el documento (1)")).toBeTruthy()
    expect(within(review).getByText("Extra")).toBeTruthy()
    expect(within(review).getByText("Campos que ya no existen en el formulario (1)")).toBeTruthy()
    expect(within(review).getByRole("button", { name: "borrada" })).toBeTruthy()

    fireEvent.click(within(review).getByRole("button", { name: "borrada" }))
    expect(double.handle.goTo).toHaveBeenCalledWith("formulario:borrada")
  })

  it("una tabla que solo tiene su título en la hoja también se puede seleccionar", () => {
    const { place } = mount()
    open(place)
    act(() => double.props!.onInventory!({ claves: ["formulario:descripcion", "formulario:extra"], tablas: [{ titulo: "formulario:unidades", claves: [] }] }))
    const button = document.querySelector<HTMLButtonElement>('[data-question="formulario:unidades"]')!
    expect(button.disabled).toBe(false)
    fireEvent.click(button)
    expect(double.handle.goTo).toHaveBeenCalledWith("formulario:unidades")
  })

  it("con todo puesto dice que coincide con el formulario", () => {
    const { place } = mount()
    open(place)
    inventory(["formulario:descripcion", "formulario:unidades/tema", "formulario:extra"])
    expect(document.querySelector("[data-sheet-review]")!.textContent).toContain("Todo coincide con el formulario")
  })

  it("al tocar una pregunta selecciona su campo en la hoja, y al elegir un campo en la hoja se resalta su pregunta", () => {
    const { place } = mount()
    open(place)
    inventory(["formulario:descripcion", "formulario:unidades/tema", "formulario:extra"])

    fireEvent.click(document.querySelector('[data-question="formulario:descripcion"]')!)
    expect(double.handle.goTo).toHaveBeenCalledWith("formulario:descripcion")

    act(() => double.props!.onSelection!({ clave: "formulario:extra", tabla: null }))
    expect(document.querySelector('[data-question="formulario:extra"]')!.getAttribute("aria-current")).toBe("true")
    expect(document.querySelector('[data-question="formulario:descripcion"]')!.getAttribute("aria-current")).toBeNull()
    expect(document.querySelector("[data-sheet-selected]")!.textContent).toContain("Extra")
    expect(document.querySelector("[data-sheet-selected]")!.textContent).toContain("Lo escribe el docente en el formulario")
  })

  it("explica la tabla seleccionada: qué se repite, y avisa si no coincide con el formulario", () => {
    const { place } = mount()
    open(place)
    inventory(["formulario:descripcion", "formulario:extra", "formulario:unidades/vieja"])
    act(() => double.props!.onSelection!({ clave: "formulario:unidades/vieja", tabla: { titulo: "", claves: ["formulario:unidades/vieja"] } }))

    const card = document.querySelector<HTMLElement>("[data-sheet-table]")!
    expect(card.textContent).toContain("Tabla «Unidades curriculares»")
    expect(card.textContent).toContain("Se repiten por cada fila")
    expect(card.textContent).toContain("No coincide con el formulario: faltan 1 celdas y sobran 1")
    expect(card.querySelector("[data-sheet-missing-cells]")!.textContent).toContain("Faltan en la hoja")
    expect(card.querySelector("[data-sheet-extra-cells]")!.textContent).toContain("vieja")
    expect(card.textContent).toContain("Puede arreglarlo a mano")
    fireEvent.click(within(card.querySelector<HTMLElement>("[data-sheet-extra-cells]")!).getByRole("button", { name: "vieja" }))
    expect(double.handle.goTo).toHaveBeenCalledWith("formulario:unidades/vieja")
    expect(document.querySelector("[data-sheet-stale]")!.textContent).toContain("Unidades curriculares: faltan 1, sobran 1")

    fireEvent.click(card.querySelector("[data-sheet-redraw]")!)
    expect(double.handle.redraw).not.toHaveBeenCalled()
    expect(card.textContent).toContain("se pierden sus colores y anchos")
    fireEvent.click(within(card).getByRole("button", { name: "Redibujar" }))
    expect(double.handle.redraw).toHaveBeenCalledExactlyOnceWith("formulario:unidades")
  })

  it("un campo del sistema y un aviso se explican sin pregunta", () => {
    const { place } = mount()
    open(place)
    act(() => double.props!.onSelection!({ clave: "sistema:nombre_docente", tabla: null }))
    expect(document.querySelector("[data-sheet-selected]")!.textContent).toContain("Dato del sistema")
    act(() => double.props!.onSelection!({ clave: "sistema:aviso:fin:tabla", tabla: null }))
    expect(document.querySelector("[data-sheet-selected]")!.textContent).toContain("no se guarda en el documento")
  })

  it("con el panel abierto, un cambio de la hoja vuelve a pedir la revisión", () => {
    vi.useFakeTimers()
    const { place } = mount()
    open(place)
    double.handle.askInventory.mockClear()
    act(() => double.props!.onChange())
    expect(double.handle.askInventory).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(900))
    expect(double.handle.askInventory).toHaveBeenCalledOnce()
    vi.useRealTimers()
  })
})