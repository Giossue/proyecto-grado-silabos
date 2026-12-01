import { fireEvent, render, screen, within } from "@testing-library/react"
import { useState } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { SyllabusDetail, SyllabusField } from "@/api/syllabi"
import { FieldResponseEditor } from "@/components/domain/syllabus/FieldResponseEditor"
import { SyllabusTeacherForm } from "@/components/domain/syllabus/SyllabusTeacherForm"
import { cellText } from "@/lib/fieldSegments"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { flush } from "@/test/render"

type Editor = import("@tiptap/core").Editor

const CELL_ATTRS = { colspan: 1, rowspan: 1, textAlign: null }
const paragraph = (text: string): DocumentNode => ({ type: "paragraph", attrs: { textAlign: "left" }, ...(text ? { content: [{ type: "text", text }] } : {}) })
const cell = (text: string, type = "tableCell", attrs: Record<string, unknown> = {}): DocumentNode => ({ type, attrs: { ...CELL_ATTRS, ...attrs }, content: [paragraph(text)] })
const row = (...cells: DocumentNode[]): DocumentNode => ({ type: "tableRow", content: cells })
const body = (...texts: string[]): DocumentNode => row(...texts.map((text) => cell(text)))
const levelTable = (...rows: DocumentNode[]): DocumentNode => ({
  type: "table",
  content: [
    row(cell("Resultados de aprendizaje de la asignatura", "tableHeader", { rowspan: 2 }), cell("Nivel de contribución", "tableHeader", { colspan: 3 }), cell("Resultados que aportan al perfil", "tableHeader", { rowspan: 2 })),
    row(cell("ALTA (A)", "tableHeader"), cell("MEDIA (M)", "tableHeader"), cell("BAJA (B)", "tableHeader")),
    ...rows,
  ],
})
const levelDoc = (...rows: DocumentNode[]): DocumentNode => ({
  type: "doc",
  attrs: { ownText: true },
  content: [paragraph("Relación con el perfil de egreso"), levelTable(...rows), { type: "paragraph" }],
})

const field = (value: DocumentNode, patch: Partial<SyllabusField> = {}): SyllabusField =>
  ({ id: "f9", key: "contribucion_perfil", label: "Perfil", quien_llena: "carrera", teacher_editable: true, required: true, teacher_edits: true, value, ...patch }) as SyllabusField
const sections = (item: SyllabusField): SyllabusDetail["sections"] => [{ id: "s9", key: "perfil", title: "9. Perfil", description: null, orientation: "portrait", fields: [item] }]

const mountTeacher = async (value: DocumentNode, patch: Partial<SyllabusField> = {}) => {
  const onValueChange = vi.fn()
  const view = render(<SyllabusTeacherForm sections={sections(field(value, patch))} onValueChange={onValueChange} />)
  await vi.waitFor(() => expect(view.container.querySelector(".free-text-editor__content")).not.toBeNull())
  await flush()
  const last = (): DocumentNode => onValueChange.mock.calls.at(-1)![1] as DocumentNode
  return { ...view, onValueChange, last }
}
const tableOf = (document: DocumentNode): DocumentNode => document.content!.find((node) => node.type === "table")!
const rowTexts = (document: DocumentNode, index: number): Array<string | null> => tableOf(document).content![index]!.content!.map(cellText)
const radio = (group: string, option: string): HTMLElement => within(screen.getByRole("radiogroup", { name: group })).getByRole("radio", { name: option })

describe("el campo con tablas del docente", () => {
  it("deja el texto en su editor y la tabla aparte, fuera de la barra de formato", async () => {
    const { container } = await mountTeacher(levelDoc(body("Analiza datos", "x", "", "", "Resuelve problemas")))
    const editors = [...container.querySelectorAll(".free-text-editor")]
    expect(editors.length).toBeGreaterThan(0)
    for (const editor of editors) expect(editor.querySelector("table")).toBeNull()
    expect(editors[0]!.textContent).toContain("Relación con el perfil de egreso")
    expect(screen.getByRole("table", { name: "Perfil" })).toBeTruthy()
    expect(screen.getByRole("textbox", { name: "Resultados de aprendizaje de la asignatura, fila 1" })).toBeTruthy()
    expect(screen.queryByRole("button", { name: "Insertar tabla" })).toBeNull()
  })

  it("abrir el campo sin tocar nada no cambia lo guardado", async () => {
    const { onValueChange } = await mountTeacher(levelDoc(body("Analiza datos", "x", "", "", "Resuelve problemas")))
    expect(onValueChange).not.toHaveBeenCalled()
  })

  it("escribir en una celda guarda un párrafo por línea y deja el resto igual", async () => {
    const value = levelDoc(body("Analiza datos", "x", "", "", ""))
    const { last } = await mountTeacher(value)
    fireEvent.change(screen.getByRole("textbox", { name: "Resultados que aportan al perfil, fila 1" }), { target: { value: "Uno\nDos" } })
    expect(tableOf(last()).content![2]!.content![4]!.content).toEqual([paragraph("Uno"), paragraph("Dos")])
    expect(last().content![0]).toEqual(value.content![0])
    expect(last().content![2]).toEqual(value.content![2])
    expect(last().attrs).toEqual({ ownText: true })
    expect(tableOf(last()).content!.slice(0, 2)).toEqual(tableOf(value).content!.slice(0, 2))
  })

  it("escribir en el texto no cambia la tabla", async () => {
    const value = levelDoc(body("Analiza datos", "x", "", "", ""))
    const { container, last } = await mountTeacher(value)
    const editor = (container.querySelector(".free-text-editor__content") as unknown as { editor: Editor }).editor
    editor.chain().setTextSelection(3).insertContent("Nueva ").run()
    await flush()
    expect(JSON.stringify(last().content![0])).toContain("Nueva")
    expect(tableOf(last())).toEqual(tableOf(value))
  })
})

describe("un campo que es solo una tabla", () => {
  const onlyTable = (): DocumentNode => ({ type: "doc", content: [levelTable(body("Analiza datos", "x", "", "", "P1")), { type: "paragraph" }] })

  it("muestra solo la tabla, sin editor de texto vacío antes ni después", async () => {
    const view = render(<SyllabusTeacherForm sections={sections(field(onlyTable()))} />)
    await vi.waitFor(() => expect(screen.getByRole("table", { name: "Perfil" })).toBeTruthy())
    await flush()
    expect(view.container.querySelector(".free-text-editor")).toBeNull()
    expect(screen.queryByRole("toolbar")).toBeNull()
  })

  it("al escribir en una celda conserva el párrafo vacío guardado tras la tabla", async () => {
    const onValueChange = vi.fn()
    render(<SyllabusTeacherForm sections={sections(field(onlyTable()))} onValueChange={onValueChange} />)
    await vi.waitFor(() => expect(screen.getByRole("table", { name: "Perfil" })).toBeTruthy())
    fireEvent.change(screen.getByRole("textbox", { name: "Resultados que aportan al perfil, fila 1" }), { target: { value: "P2" } })
    const written = onValueChange.mock.calls.at(-1)![1] as DocumentNode
    expect(written.content).toHaveLength(2)
    expect(written.content![1]).toEqual({ type: "paragraph" })
  })

  it("los encabezados agrupados forman una sola cabecera con borde bajo cada celda", async () => {
    render(<SyllabusTeacherForm sections={sections(field(onlyTable(), { row_tables: [true] } as Partial<SyllabusField>))} />)
    await vi.waitFor(() => expect(screen.getByRole("table", { name: "Perfil" })).toBeTruthy())
    const heads = [...screen.getByRole("table", { name: "Perfil" }).querySelectorAll("thead th")]
    expect(heads.map((head) => head.textContent)).toEqual(["Resultados de aprendizaje de la asignatura", "Nivel de contribución", "Resultados que aportan al perfil", "Acciones", "ALTA (A)", "MEDIA (M)", "BAJA (B)"])
    for (const head of heads) expect(head.className).toContain("border-b")
  })
})

describe("borrar todo el texto del campo", () => {
  function Controlled({ start }: { start: DocumentNode }) {
    const [value, setValue] = useState(start)
    return <FieldResponseEditor id="campo" label="Perfil" rewrite fieldKey="contribucion_perfil" value={value} onValueChange={setValue} />
  }

  it("deja su editor a la vista para seguir escribiendo", async () => {
    const { container } = render(<Controlled start={levelDoc(body("Analiza datos", "x", "", "", ""))} />)
    await vi.waitFor(() => expect(container.querySelector(".free-text-editor__content")).not.toBeNull())
    await flush()
    const editor = (container.querySelector(".free-text-editor__content") as unknown as { editor: Editor }).editor
    editor.commands.clearContent(true)
    await flush()
    expect(editor.getText()).toBe("")
    expect(container.querySelector(".free-text-editor__content")).not.toBeNull()
  })
})

describe("el nivel de contribución del punto 9", () => {
  it("elige uno por fila: la «x» guardada sale marcada y elegir otro escribe «X» solo en esa columna", async () => {
    const value = levelDoc(body("Analiza datos", "x", "", "", "P1"), body("Diseña modelos", "", "", "", "P2"))
    const { last } = await mountTeacher(value)
    expect(radio("Analiza datos", "ALTA (A)").getAttribute("aria-checked")).toBe("true")
    expect(radio("Diseña modelos", "ALTA (A)").getAttribute("aria-checked")).toBe("false")
    fireEvent.click(radio("Analiza datos", "MEDIA (M)"))
    await flush()
    expect(rowTexts(last(), 2)).toEqual(["Analiza datos", "", "X", "", "P1"])
    expect(tableOf(last()).content![3]).toEqual(tableOf(value).content![3])
  })

  it("una fila con varios niveles marcados sale sin opción y con aviso, y no cambia hasta elegir", async () => {
    const { onValueChange, last } = await mountTeacher(levelDoc(body("Analiza datos", "x", "X", "x", "P1")))
    expect(screen.getByText("Marcó varios niveles; elija uno")).toBeTruthy()
    for (const level of ["ALTA (A)", "MEDIA (M)", "BAJA (B)"]) expect(radio("Analiza datos", level).getAttribute("aria-checked")).toBe("false")
    expect(onValueChange).not.toHaveBeenCalled()
    fireEvent.click(radio("Analiza datos", "BAJA (B)"))
    await flush()
    expect(rowTexts(last(), 2)).toEqual(["Analiza datos", "", "", "X", "P1"])
  })

  it("se puede quitar el nivel elegido", async () => {
    const { last } = await mountTeacher(levelDoc(body("Analiza datos", "", "X", "", "P1")))
    fireEvent.click(screen.getByRole("button", { name: "Quitar nivel de Analiza datos" }))
    await flush()
    expect(rowTexts(last(), 2)).toEqual(["Analiza datos", "", "", "", "P1"])
  })

  it("una fila sin texto en la primera celda se nombra por su número", async () => {
    await mountTeacher(levelDoc(body("", "", "", "", "")))
    expect(screen.getByRole("radiogroup", { name: "Fila 1" })).toBeTruthy()
    expect(screen.queryByRole("button", { name: /Quitar nivel/u })).toBeNull()
  })

  it("si una celda del nivel tiene otro texto, la fila se llena con casillas", async () => {
    const { last } = await mountTeacher(levelDoc(body("Analiza datos", "", "Bastante", "", "P1")))
    expect(screen.queryByRole("radiogroup", { name: "Analiza datos" })).toBeNull()
    const box = screen.getByRole("textbox", { name: "MEDIA (M), fila 1" }) as HTMLTextAreaElement
    expect(box.value).toBe("Bastante")
    fireEvent.change(box, { target: { value: "X" } })
    expect(rowTexts(last(), 2)).toEqual(["Analiza datos", "", "X", "", "P1"])
  })

  it("en otro campo con la misma tabla las columnas siguen siendo casillas", async () => {
    await mountTeacher(levelDoc(body("Analiza datos", "x", "", "", "P1")), { key: "otro_campo" })
    expect(screen.queryByRole("radiogroup")).toBeNull()
    expect((screen.getByRole("textbox", { name: "ALTA (A), fila 1" }) as HTMLTextAreaElement).value).toBe("x")
  })

  it("con el sílabo bloqueado no deja elegir", async () => {
    render(<SyllabusTeacherForm sections={sections(field(levelDoc(body("Analiza datos", "x", "", "", "P1"))))} disabled />)
    await flush()
    await vi.waitFor(() => expect(screen.getByRole("radiogroup", { name: "Analiza datos" })).toBeTruthy())
    expect(radio("Analiza datos", "MEDIA (M)").hasAttribute("disabled")).toBe(true)
  })
})

describe("Coordinación llena las tablas igual que el docente", () => {
  it("la tabla del punto 9 sale como formulario con elección por fila, fuera del editor", async () => {
    const onValueChange = vi.fn()
    const template = levelDoc(body("", "", "", "", ""))
    const { container } = render(<FieldResponseEditor id="ficha-f9" label="Perfil" career fieldKey="contribucion_perfil" template={template} value={null} onValueChange={onValueChange} />)
    await vi.waitFor(() => expect(container.querySelector(".free-text-editor__content")).not.toBeNull())
    await flush()
    for (const editor of container.querySelectorAll(".free-text-editor")) expect(editor.querySelector("table")).toBeNull()
    fireEvent.click(radio("Fila 1", "ALTA (A)"))
    await flush()
    expect(rowTexts(onValueChange.mock.calls.at(-1)![0] as DocumentNode, 2)).toEqual(["", "X", "", "", ""])
  })
})

describe("las opciones de Coordinación en un campo con tabla", () => {
  beforeEach(() => {
    Object.defineProperty(Range.prototype, "getClientRects", { value: () => Object.assign([], { item: () => null }), configurable: true })
    Object.defineProperty(Range.prototype, "getBoundingClientRect", { value: () => new DOMRect(0, 0, 0, 0), configurable: true })
  })
  afterEach(() => {
    Reflect.deleteProperty(Range.prototype, "getClientRects")
    Reflect.deleteProperty(Range.prototype, "getBoundingClientRect")
  })

  it("«Insertar opción» sigue en la barra del texto y pega en el texto", async () => {
    const { last } = await mountTeacher(levelDoc(body("Analiza datos", "x", "", "", "P1")), { teacher_options: { kind: "una", options: ["Aula invertida"] } })
    await vi.waitFor(() => expect(screen.getAllByRole("button", { name: "Insertar opción" })).toHaveLength(1))
    fireEvent.keyDown(screen.getByRole("button", { name: "Insertar opción" }), { key: "Enter" })
    await flush()
    fireEvent.click([...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((item) => item.textContent === "Aula invertida")!)
    await flush()
    expect(JSON.stringify(last().content![0])).toContain("Aula invertida")
    expect(tableOf(last())).toEqual(tableOf(levelDoc(body("Analiza datos", "x", "", "", "P1"))))
  })
})
