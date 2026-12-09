import { act, fireEvent } from "@testing-library/react"
import type { ComponentProps } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { searchLibraryCatalog } from "@/api/libraryCatalog"
import { FieldResponseEditor } from "@/components/domain/syllabus/FieldResponseEditor"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import definition from "@silabos/shared/test/fixtures/template-definition.json"
import { catalogResults } from "@/test/libraryCatalog"
import { flush, renderWithProviders as render } from "@/test/render"

vi.mock("@/api/libraryCatalog", () => ({ searchLibraryCatalog: vi.fn() }))

type Props = Omit<ComponentProps<typeof FieldResponseEditor>, "onValueChange">

const block = (kind: string, value: Record<string, unknown> = {}): DocumentNode => ({ type: "doc", content: [{ type: "documentBlock", attrs: { kind, props: {}, value } }] })
const week = () => ({ contenidos: "", acd_h: "", ape_h: "", aa_h: "", acd: "", ape: "", aa: "", evaluacion: "" })
const units = () => Array.from({ length: 4 }, () => ({ nombre: "", resultado: "", semanas: Array.from({ length: 4 }, week) }))
const cell = (type: "tableHeader" | "tableCell", text = ""): DocumentNode => ({ type, content: [{ type: "paragraph", content: text ? [{ type: "text", text }] : [] }] })
const bibliography: DocumentNode = { type: "doc", content: [{ type: "table", content: [
  { type: "tableRow", content: [cell("tableHeader", "Autor"), cell("tableHeader", "Título")] },
  { type: "tableRow", content: [cell("tableCell"), cell("tableCell")] },
] }] }
const mountWith = (props: Props) => {
  const onValueChange = vi.fn()
  const view = render(<FieldResponseEditor {...props} onValueChange={onValueChange} />)

  return {
    ...view,
    onValueChange,
    emitted: (): DocumentNode => onValueChange.mock.calls.at(-1)![0] as DocumentNode,
    update: (next: Partial<Props>) => view.rerender(<FieldResponseEditor {...props} {...next} onValueChange={onValueChange} />),
  }
}
const mountEditor = (template: DocumentNode, value: DocumentNode | null) => mountWith({ id: "campo", label: "Campo", template, value })
const get = (container: HTMLElement, selector: string): HTMLElement => container.querySelector<HTMLElement>(selector)!
const buttonText = (container: HTMLElement, text: string): HTMLButtonElement => [...container.querySelectorAll("button")].find((button) => button.textContent === text)!

const reversed = (properties: Record<string, unknown>) => Object.fromEntries(Object.entries(properties).reverse())
const scrambledDefinition = (): TemplateDefinitionPayload => {
  const copy = structuredClone(definition) as unknown as TemplateDefinitionPayload
  type List = { items: { properties: Record<string, unknown> } }
  const unit = (copy.blocks.unidades!.value.units as unknown as List).items
  const weeks = unit.properties.semanas as List
  weeks.items.properties = reversed(weeks.items.properties)
  unit.properties = reversed(unit.properties)
  const books = (copy.blocks.bibliografia!.value.libros as unknown as List).items
  books.properties = reversed(books.properties)
  return copy
}
const numberedWeeksDefinition = (): TemplateDefinitionPayload => {
  const copy = structuredClone(definition) as unknown as TemplateDefinitionPayload
  type List = { items: { properties: Record<string, unknown> } }
  const weeks = ((copy.blocks.unidades!.value.units as unknown as List).items.properties.semanas as List).items
  const { contenidos, ...rest } = weeks.properties
  weeks.properties = { contenidos, semana: { type: "number", title: "Semanas", maximum: 52, multipleOf: 1, numbered: true }, ...rest }
  copy.blocks.unidades!.layout = JSON.parse(JSON.stringify(copy.blocks.unidades!.layout).replace('"counter":"semana"', '"value":"semana"')) as DocumentNode[]
  return copy
}
const headRows = (container: Element) =>
  [...container.querySelectorAll("thead tr")].map((row) =>
    [...row.querySelectorAll("th")].filter((cell) => cell.textContent !== "Acciones").map((cell) => [cell.textContent, cell.colSpan, cell.rowSpan]),
  )
const groupedHeader = (weeks: string) => [
  [
    ["Contenidos temáticos de la unidad", 1, 3],
    [weeks, 1, 3],
    ["Horas por semana — Organización del aprendizaje", 3, 1],
    ["ACTIVIDADES DE APRENDIZAJE", 3, 1],
    ["Evaluación de los aprendizajes", 1, 3],
  ],
  [
    ["DOCENCIA", 1, 1],
    ["ESTUDIANTE", 2, 1],
    ["Aprendizaje en contacto con el docente (ACD)", 1, 2],
    ["Aprendizaje práctico-experimental (APE)", 1, 2],
    ["Aprendizaje autónomo (AA)", 1, 2],
  ],
  [
    ["ACD", 1, 1],
    ["APE", 1, 1],
    ["AA", 1, 1],
  ],
]
const heads = (container: Element) => [...container.querySelectorAll('[data-slot="table-head"]')].map((head) => head.textContent).filter((text) => text !== "Acciones")
const precedes = (first: Element, second: Element) => Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING)
const withHours = (hours: Array<[number, number, "acd_h" | "ape_h" | "aa_h", string]>) => {
  const list = units() as Array<{ nombre: string; resultado: string; semanas: Array<Record<string, string>> }>
  for (const [unit, row, key, text] of hours) list[unit]!.semanas[row]![key] = text
  return list
}
const subjectHours = (docencia: string, practicas: string, autonomas: string) =>
  setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, { horas_docencia: docencia, horas_practicas: practicas, horas_autonomas: autonomas })
const hourLines = (container: HTMLElement) => [...container.querySelectorAll("[data-hours-budget] li")].map((line) => line.textContent)

describe("FieldResponseEditor", () => {
  beforeEach(() => setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, { horas_docencia: "64", horas_practicas: "0", horas_autonomas: "0" }))

  it("un campo de texto libre ofrece formato y listas, pero no tablas", async () => {
    const { container } = mountEditor({ type: "doc", content: [{ type: "paragraph" }] }, null)
    await flush()

    await vi.waitFor(() => expect(container.querySelector('[aria-label="Lista con viñetas"]')).not.toBeNull())
    expect(container.querySelector('[aria-label="Insertar tabla"]')).toBeNull()
    expect(container.querySelector("textarea")).toBeNull()
  })

  it("un «Texto libre» sin formato, aunque esté solo en su campo, se escribe en un cuadro simple", async () => {
    const lone: DocumentNode = { type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "texto", options: [], value: "", format: false } }] }] }
    const { container } = mountEditor(lone, null)
    await flush()

    expect(container.querySelector('textarea[aria-label="Campo"]')!.getAttribute("maxlength")).toBe("3000")
    expect(container.querySelector('[aria-label="Lista con viñetas"]')).toBeNull()
  })

  it("el cuadro simple muestra lo que el servidor trajo del texto con formato, línea por línea", async () => {
    const box = (value: string): DocumentNode => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "texto", options: [], value, format: false } }] }] })
    const { container } = mountEditor(box(""), box("Uno\nDos"))
    await flush()

    expect(container.querySelector<HTMLTextAreaElement>('textarea[aria-label="Campo"]')!.value).toBe("Uno\nDos")
  })

  it("las unidades van en un acordeón y sus semanas en una tabla del sistema, numeradas en orden", async () => {
    const { container, emitted } = mountEditor(block("unidades"), block("unidades", { units: units() }))

    expect(container.textContent).toContain("Unidad 4")
    expect(container.querySelector('[aria-label="ACD, semana 5"]')).toBeNull()
    fireEvent.click(get(container, '[aria-label="Unidad 2"] button'))
    await flush()
    const second = get(container, '[aria-label="Unidad 2"]')
    expect([...second.querySelectorAll('[data-slot="table-head"]')].map((head) => head.textContent)).toContain("Contenidos temáticos de la unidad")
    expect(second.querySelector('[aria-label="ACD, semana 5"]')).not.toBeNull()
    expect(get(container, "#campo-0-units-0-semanas-0-acd_h").getAttribute("aria-label")).toBe("ACD, semana 1")
    expect(get(container, "#campo-0-units-0-nombre").tagName).toBe("INPUT")
    expect(get(container, "#campo-0-units-0-resultado").tagName).toBe("TEXTAREA")

    const hours = get(container, "#campo-0-units-0-semanas-0-acd_h") as HTMLInputElement
    hours.value = "2,5"
    hours.setSelectionRange(3, 3)
    const typed = (data: string): boolean => !hours.dispatchEvent(new InputEvent("beforeinput", { data, cancelable: true }))
    expect(typed("a")).toBe(true)
    expect(typed("5")).toBe(false)
    expect(typed(",")).toBe(true)

    fireEvent.change(get(container, "#campo-0-units-0-nombre"), { target: { value: "Fundamentos" } })
    const value = emitted().content![0]!.attrs!.value as { units: Array<{ nombre: string }> }
    expect(value.units[0]!.nombre).toBe("Fundamentos")
  })

  it("las columnas y los campos siguen el diseño de la tabla aunque la definición guardada venga desordenada", () => {
    setTemplateRuntime(scrambledDefinition(), { horas_docencia: "64", horas_practicas: "0", horas_autonomas: "0" })
    const filled = units().map((unit, index) => (index === 1 ? { ...unit, semanas: [] } : unit))
    const { container } = mountEditor(block("unidades"), block("unidades", { units: filled }))

    const first = get(container, '[aria-label="Unidad 1"]')
    expect(headRows(first)).toEqual(groupedHeader("Semanas"))
    expect(precedes(get(container, "#campo-0-units-0-nombre"), get(container, "#campo-0-units-0-resultado"))).toBe(true)
    expect(precedes(get(container, "#campo-0-units-0-resultado"), first.querySelector("table")!)).toBe(true)
    expect(get(container, '[aria-label="Unidad 2"]').textContent).not.toContain("Falta")
  })

  it("cada semana muestra su número en la columna «Semanas» de la plantilla, seguido entre unidades", async () => {
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, { horas_docencia: "64", horas_practicas: "0", horas_autonomas: "0", semanas_periodo: "16" })
    const list = [2, 3].map((count) => ({ nombre: "", resultado: "", semanas: Array.from({ length: count }, week) }))
    const { container } = mountEditor(block("unidades"), block("unidades", { units: list }))
    fireEvent.click(get(container, '[aria-label="Unidad 2"] button'))
    await flush()

    const numbers = (unit: string) => [...get(container, `[aria-label="${unit}"]`).querySelectorAll("tbody tr")].map((row) => row.children[1]!.textContent)
    expect(headRows(get(container, '[aria-label="Unidad 1"]'))).toEqual(groupedHeader("Semanas (16)"))
    expect((get(container, '[aria-label="Unidad 1"] thead th[data-sticky-end]') as HTMLTableCellElement).rowSpan).toBe(3)
    expect(numbers("Unidad 1")).toEqual(["1", "2"])
    expect(numbers("Unidad 2")).toEqual(["3", "4", "5"])
    const footer = [...get(container, '[aria-label="Unidad 1"] [data-slot="table-footer"] tr').children].map((cell) => cell.textContent)
    expect(footer).toHaveLength(get(container, '[aria-label="Unidad 1"] tbody tr').children.length)
    expect(footer.slice(0, 5)).toEqual(["Total de horas", "", "0", "0", "0"])
  })

  it("con «numerar», la columna «Semanas» es un número que el docente cambia o borra, y una semana nueva trae el siguiente", async () => {
    setTemplateRuntime(numberedWeeksDefinition(), { horas_docencia: "64", horas_practicas: "0", horas_autonomas: "0", semanas_periodo: "16" })
    const list = [2, 3].map((count) => ({ nombre: "", resultado: "", semanas: Array.from({ length: count }, week) }))
    const view = mountEditor(block("unidades"), block("unidades", { units: list }))
    const { container, emitted } = view
    fireEvent.click(get(container, '[aria-label="Unidad 2"] button'))
    await flush()

    const unit = (name: string) => get(container, `[aria-label="${name}"]`)
    const numbers = (name: string) => [...unit(name).querySelectorAll<HTMLInputElement>('input[aria-label^="Semanas, "]')].map((input) => input.value)
    expect(headRows(unit("Unidad 1"))).toEqual(groupedHeader("Semanas (16)"))
    expect(unit("Unidad 1").querySelector("tbody tr")!.children).toHaveLength(10)
    const first = get(container, "#campo-0-units-0-semanas-0-semana") as HTMLInputElement
    expect(first.tagName).toBe("INPUT")
    expect(first.maxLength).toBe(2)
    expect(first.closest("td")!.hasAttribute("data-editable-cell")).toBe(true)
    expect(numbers("Unidad 1")).toEqual(["1", "2"])
    expect(numbers("Unidad 2")).toEqual(["3", "4", "5"])

    fireEvent.click([...unit("Unidad 2").querySelectorAll("button")].find((button) => button.textContent === "Agregar semana")!)
    const weeksOf = (document: DocumentNode) => (document.content![0]!.attrs!.value as { units: Array<{ semanas: Array<Record<string, string>> }> }).units.map((item) => item.semanas.map((row) => row.semana))
    expect(weeksOf(emitted())).toEqual([["1", "2"], ["3", "4", "5", "6"]])

    fireEvent.change(first, { target: { value: "9" } })
    expect(weeksOf(emitted())[0]).toEqual(["9", "2"])
    fireEvent.change(first, { target: { value: "" } })
    const cleared = emitted()
    expect(weeksOf(cleared)).toEqual([["", "2"], ["3", "4", "5"]])
    view.update({ value: cleared })
    await flush()
    expect(numbers("Unidad 1")).toEqual(["", "2"])
  })

  it("una plantilla con «contador» y sin «numerar» sigue con la columna de solo lectura y sin número guardado", () => {
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, { horas_docencia: "64", horas_practicas: "0", horas_autonomas: "0", semanas_periodo: "16" })
    const { container, emitted } = mountEditor(block("unidades"), block("unidades", { units: [{ nombre: "", resultado: "", semanas: [week()] }] }))

    expect(container.querySelector('input[aria-label^="Semanas, "]')).toBeNull()
    fireEvent.change(get(container, "#campo-0-units-0-nombre"), { target: { value: "Uno" } })
    const row = (emitted().content![0]!.attrs!.value as { units: Array<{ semanas: Array<Record<string, string>> }> }).units[0]!.semanas[0]!
    expect(row).toEqual(week())
  })

  it("la bibliografía sigue el orden de la tabla y no muestra horas", () => {
    setTemplateRuntime(scrambledDefinition(), { horas_docencia: "64", horas_practicas: "0", horas_autonomas: "0" })
    const books = [{ autor: "", titulo: "", anio: "", ciudad: "", editorial: "", isbn: "", codigo: "" }]
    const { container } = mountEditor(block("bibliografia"), block("bibliografia", { libros: books }))

    expect(heads(container)).toEqual(["Autor", "Título", "Año", "Ciudad", "Editorial", "ISBN", "Código"])
    expect(container.querySelector("[data-hours-budget]")).toBeNull()
    expect(container.querySelector('[data-slot="table-footer"]')).toBeNull()
  })

  it("las celdas de texto corto crecen con su contenido como las de la tabla 6, sin saltos de línea", () => {
    const books = [{ autor: "", titulo: "", anio: "", ciudad: "", editorial: "", isbn: "", codigo: "" }]
    const { container, emitted } = mountWith({ id: "campo", label: "Campo", template: block("bibliografia"), value: block("bibliografia", { libros: books }) })

    const title = get(container, "#campo-0-libros-0-titulo")
    expect(title.tagName).toBe("TEXTAREA")
    expect(title.className).toContain("field-sizing-content")
    const enter = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })
    title.dispatchEvent(enter)
    expect(enter.defaultPrevented).toBe(true)
    fireEvent.change(title, { target: { value: "Wheater histología\nfuncional" } })
    const attrs = emitted().content![0]!.attrs as unknown as { value: { libros: Array<Record<string, string>> } }
    expect(attrs.value.libros[0]!.titulo).toBe("Wheater histología funcional")
  })

  it("muestra cuántas horas de la asignatura lleva y cuántas faltan o sobran entre todas las unidades", () => {
    subjectHours("32", "16", "48")
    const { container, update } = mountEditor(block("unidades"), block("unidades", { units: withHours([[0, 0, "acd_h", "10"], [1, 0, "acd_h", "2,5"], [0, 1, "ape_h", "16"], [2, 0, "aa_h", "52"]]) }))

    expect(container.querySelector("[data-hours-budget]")!.textContent).toContain("Horas de la asignatura")
    expect(hourLines(container)).toEqual(["ACD 12.5 de 32 · faltan 19.5", "APE 16 de 16 · completo", "AA 52 de 48 · sobran 4"])
    const lines = [...container.querySelectorAll<HTMLElement>("[data-hours-budget] li")]
    expect(lines.map((line) => line.style.color === "var(--hours-complete)")).toEqual([false, true, false])
    expect(container.querySelector("[data-hours-budget]")!.textContent).not.toMatch(/Nombres|Resultados|Semanas/)

    update({ value: block("unidades", { units: withHours([[0, 0, "acd_h", "31"], [0, 1, "ape_h", "17"], [2, 0, "aa_h", "0.1"], [2, 1, "aa_h", "0.2"]]) }) })
    expect(hourLines(container)).toEqual(["ACD 31 de 32 · falta 1", "APE 17 de 16 · sobra 1", "AA 0.3 de 48 · faltan 47.7"])
  })

  it("pasarse de las horas solo avisa: se sigue pudiendo escribir y agregar semanas", () => {
    subjectHours("1", "0", "0")
    const short = withHours([[0, 0, "acd_h", "9"]]).map((unit, index) => (index === 3 ? { ...unit, semanas: unit.semanas.slice(0, 3) } : unit))
    const { container, emitted } = mountEditor(block("unidades"), block("unidades", { units: short }))

    expect(hourLines(container)).toEqual(["ACD 9 de 1 · sobran 8"])
    fireEvent.change(get(container, "#campo-0-units-0-semanas-1-acd_h"), { target: { value: "99" } })
    expect((emitted().content![0]!.attrs!.value as { units: Array<{ semanas: Array<{ acd_h: string }> }> }).units[0]!.semanas[1]!.acd_h).toBe("99")
    expect(buttonText(container, "Agregar semana").disabled).toBe(false)
  })

  it("no muestra una hora que la asignatura no tiene y, sin el dato, muestra solo lo usado", () => {
    subjectHours("32", "0", "")
    const { container } = mountEditor(block("unidades"), block("unidades", { units: withHours([[0, 0, "aa_h", "5"]]) }))

    expect(hourLines(container)).toEqual(["ACD 0 de 32 · faltan 32", "AA 5 usadas"])
  })

  it("sin el dato de la asignatura dice «1 usada» en singular", () => {
    subjectHours("", "", "")
    const { container } = mountEditor(block("unidades"), block("unidades", { units: withHours([[0, 0, "aa_h", "1"]]) }))

    expect(hourLines(container)).toEqual(["AA 1 usada"])
  })

  it("sin ningún dato de horas y sin nada escrito no muestra el contador", () => {
    subjectHours("", "", "")
    const { container } = mountEditor(block("unidades"), block("unidades", { units: units() }))

    expect(container.querySelector("[data-hours-budget]")).toBeNull()
  })

  it("cada unidad suma sus horas al pie de su tabla", () => {
    subjectHours("32", "16", "48")
    const { container } = mountEditor(block("unidades"), block("unidades", { units: withHours([[0, 0, "acd_h", "2"], [0, 1, "acd_h", "1,5"], [0, 0, "aa_h", "3"], [1, 0, "acd_h", "7"]]) }))

    const cells = [...get(container, '[aria-label="Unidad 1"]').querySelectorAll('[data-slot="table-footer"] [data-slot="table-cell"]')].map((entry) => entry.textContent)
    expect(cells.slice(0, 5)).toEqual(["Total de horas", "", "3.5", "0", "3"])
    expect(cells.slice(5).every((text) => text === "")).toBe(true)
  })

  it("el docente agrega unidades hasta las que permite la plantilla", () => {
    const { container, emitted } = mountEditor(block("unidades"), block("unidades", { units: units() }))

    fireEvent.click(buttonText(container, "Agregar unidad"))
    expect((emitted().content![0]!.attrs!.value as { units: unknown[] }).units).toHaveLength(5)
  })

  it("el encabezado de cada unidad solo dice su número, sin el nombre ni lo que falta", () => {
    const filled = units().map((unit, index) => (index === 0 ? { ...unit, nombre: "Matrices", resultado: "Resuelve sistemas" } : index === 3 ? { ...unit, semanas: [] } : unit))
    const { container } = mountEditor(block("unidades"), block("unidades", { units: filled }))

    const triggers = [...container.querySelectorAll('[aria-label^="Unidad "] [data-slot="accordion-trigger"]')]
    expect(triggers.map((trigger) => trigger.textContent)).toEqual(["Unidad 1", "Unidad 2", "Unidad 3", "Unidad 4"])
    expect(container.textContent).not.toContain("Falta")
    expect(container.textContent).not.toContain("Pendiente")
    expect(container.querySelector("[data-block-summary]")).toBeNull()
  })

  it("una unidad nueva arranca con las semanas mínimas de la plantilla", () => {
    const limited = structuredClone(definition) as unknown as TemplateDefinitionPayload
    const unitsSchema = limited.blocks.unidades!.value.units as unknown as { minItems: number; items: { properties: { semanas: { minItems: number } } } }
    unitsSchema.items.properties.semanas.minItems = 2
    setTemplateRuntime(limited, { horas_docencia: "64", horas_practicas: "0", horas_autonomas: "0" })
    const { container, emitted } = mountEditor(block("unidades"), block("unidades", { units: units() }))

    fireEvent.click(buttonText(container, "Agregar unidad"))
    expect((emitted().content![0]!.attrs!.value as { units: Array<{ semanas: unknown[] }> }).units[4]!.semanas).toHaveLength(2)
  })

  it("un campo de plantilla antigua que solo tiene bloques también se llena como formulario", () => {
    const { container } = mountWith({ id: "campo", label: "Unidades", template: null, value: block("unidades", { units: units() }) })

    expect(container.querySelector('[role="textbox"]')).toBeNull()
    expect(container.textContent).toContain("Unidad 1")
    expect(container.querySelector("[data-block-summary]")).toBeNull()
  })

  it("un aviso al lado sale junto a la primera etiqueta del formulario, una sola vez", () => {
    const { container } = mountWith({ id: "campo", label: "Campo", required: true, template: block("identificacion"), value: block("identificacion", { disability: { answer: "si", type: "", description: "" } }), aside: <span data-aside="">Guardado</span> })

    const asides = container.querySelectorAll("[data-aside]")
    expect(asides).toHaveLength(1)
    const first = container.querySelector('[data-slot="field-label"]')!
    expect(asides[0]!.parentElement).toBe(first.parentElement)
    expect(first.textContent).toContain("Estudiantes con discapacidad")
  })

  it("los datos de discapacidad aparecen solo si responde Sí y llevan asterisco de obligatorio", () => {
    const { container, update } = mountWith({ id: "campo", label: "Campo", required: true, template: block("identificacion"), value: block("identificacion", { disability: { answer: "no", type: "", description: "" } }) })
    expect(container.textContent).toContain("Estudiantes con discapacidad*")
    expect(container.textContent).not.toContain("Tipo de discapacidad")

    update({ value: block("identificacion", { disability: { answer: "si", type: "", description: "" } }) })
    expect(container.textContent).toContain("Tipo de discapacidad")
  })

  it("una tabla de respuestas se llena dentro de una tabla del sistema con el encabezado de la plantilla", () => {
    const { container, emitted } = mountEditor(bibliography, null)

    expect([...container.querySelectorAll('[data-slot="table-head"]')].map((head) => head.textContent)).toEqual(["Autor", "Título", "Acciones"])
    expect(get(container, "#campo-0-1-0").getAttribute("aria-label")).toBe("Autor, fila 1")
    fireEvent.change(get(container, "#campo-0-1-0"), { target: { value: "García" } })
    expect(emitted().content![0]!.content![1]!.content![0]!.content![0]!.content![0]!.text).toBe("García")

    fireEvent.click(buttonText(container, "Agregar fila"))
    expect(emitted().content![0]!.content).toHaveLength(3)
  })

  it("un encabezado de dos niveles nombra cada columna por su celda más baja", () => {
    const head = (text: string, attrs: Record<string, number> = {}): DocumentNode => ({ ...cell("tableHeader", text), attrs })
    const contribution: DocumentNode = { type: "doc", content: [{ type: "table", content: [
      { type: "tableRow", content: [head("Resultado de la asignatura", { rowspan: 2 }), head("Nivel", { colspan: 2 }), head("Resultado de la carrera", { rowspan: 2 })] },
      { type: "tableRow", content: [head("Alta"), head("Baja")] },
      { type: "tableRow", content: [cell("tableCell"), cell("tableCell"), cell("tableCell"), cell("tableCell")] },
    ] }] }
    const { container } = mountEditor(contribution, null)

    expect(["#campo-0-2-0", "#campo-0-2-1", "#campo-0-2-2", "#campo-0-2-3"].map((id) => get(container, id).getAttribute("aria-label")))
      .toEqual(["Resultado de la asignatura, fila 1", "Alta, fila 1", "Baja, fila 1", "Resultado de la carrera, fila 1"])
  })

  describe("bibliografía con el catálogo de la biblioteca", () => {
    const empty = { autor: "", titulo: "", anio: "", ciudad: "", editorial: "", isbn: "", codigo: "" }
    const found = { id: "10525", title: "Proyectos de inversión", author: "Sapag Chain, Nassir", year: "2011", place: "Santiago de Chile", publisher: "Pearson Educación", isbn: "9789563431063", call_number: "658.404 S2411p", format: "Libro físico", kind: "Libro", locations: ["MATRIZ"] }
    const mountBibliography = (disabled = false) => mountWith({ id: "campo", label: "Campo", template: block("bibliografia"), value: block("bibliografia", { libros: [empty] }), disabled })
    const buttonWith = (text: string): HTMLButtonElement | undefined => [...document.body.querySelectorAll("button")].find((item) => item.textContent?.trim() === text)

    it("ofrece «Buscar en la biblioteca física» y llena la fila con el libro elegido", async () => {
      vi.mocked(searchLibraryCatalog).mockResolvedValue(catalogResults([found]))
      const { emitted } = mountBibliography()
      await flush()

      fireEvent.click(buttonWith("Buscar en la biblioteca física")!)
      await flush()
      fireEvent.change(document.body.querySelector<HTMLInputElement>('[aria-label="Texto a buscar"]')!, { target: { value: "Sapag" } })
      await flush()
      fireEvent.submit(document.body.querySelector('[role="dialog"] form')!)
      await flush()
      fireEvent.click(buttonWith("Agregar")!)
      await flush()

      const attrs = emitted().content![0]!.attrs as unknown as { value: { libros: Array<Record<string, string>> } }
      expect(attrs.value.libros).toEqual([{ autor: "Sapag Chain, Nassir", titulo: "Proyectos de inversión", anio: "2011", ciudad: "Santiago de Chile", editorial: "Pearson Educación", isbn: "9789563431063", codigo: "Libro físico" }])
    })

    const filled = { autor: "Sapag Chain, Nassir", titulo: "Proyectos de inversión", anio: "2011", ciudad: "Santiago de Chile", editorial: "Pearson Educación", isbn: "9789563431063", codigo: "658.404 S2411p" }
    const booksOf = (emitted: () => { content?: Array<{ attrs?: unknown }> }): Array<Record<string, string>> =>
      (emitted().content![0]!.attrs as unknown as { value: { libros: Array<Record<string, string>> } }).value.libros

    it("no hay botón «Limpiar»: con una sola fila, «Quitar» la vacía en vez de quitarla", async () => {
      const { emitted } = mountWith({ id: "campo", label: "Campo", template: block("bibliografia"), value: block("bibliografia", { libros: [filled] }) })
      await flush()

      expect(document.body.querySelector('[aria-label^="Limpiar"]')).toBeNull()
      const remove = document.body.querySelector<HTMLButtonElement>('[aria-label="Quitar libro 1"]')!
      expect(remove.disabled).toBe(false)
      fireEvent.click(remove)
      await flush()

      expect(booksOf(emitted)).toEqual([{ autor: "", titulo: "", anio: "", ciudad: "", editorial: "", isbn: "", codigo: "" }])
    })

    it("con más de una fila, «Quitar» quita la fila", async () => {
      const other = { ...filled, autor: "Baca Urbina, Gabriel", titulo: "Evaluación de proyectos" }
      const { emitted } = mountWith({ id: "campo", label: "Campo", template: block("bibliografia"), value: block("bibliografia", { libros: [filled, other] }) })
      await flush()

      fireEvent.click(document.body.querySelector<HTMLButtonElement>('[aria-label="Quitar libro 1"]')!)
      await flush()

      expect(booksOf(emitted)).toEqual([other])
    })

    it("el tooltip de «Quitar» dice solo «libro», sin número de fila", async () => {
      mountBibliography()
      await flush()
      const trigger = document.body.querySelector('[aria-label="Quitar libro 1"]')!.parentElement!
      fireEvent.pointerMove(trigger, { pointerType: "mouse" })
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 50))
      })
      await flush()
      const tips = Array.from(document.body.querySelectorAll('[role="tooltip"]')).map((tip) => tip.textContent)
      expect(tips).toContain("Quitar libro")
    })

    it("«Quitar» no se puede usar en la única fila si está vacía", async () => {
      mountBibliography()
      await flush()
      expect(document.body.querySelector<HTMLButtonElement>('[aria-label="Quitar libro 1"]')!.disabled).toBe(true)
    })

    it("con el sílabo bloqueado no se puede buscar", async () => {
      mountBibliography(true)
      await flush()

      expect(buttonWith("Buscar en la biblioteca física")!.disabled).toBe(true)
    })
  })
})
