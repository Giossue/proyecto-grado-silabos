import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import type { SyllabusDetail, SyllabusField } from "@/api/syllabi"
import { FieldResponseEditor } from "@/components/domain/syllabus/FieldResponseEditor"
import { SyllabusTeacherForm } from "@/components/domain/syllabus/SyllabusTeacherForm"
import { documentTables } from "@/lib/fieldResponses"
import { nodesOfType, type DocumentNode } from "@silabos/shared/lib/templateDocument"
import { flush } from "@/test/render"

const paragraph = (text: string): DocumentNode => (text ? { type: "paragraph", content: [{ type: "text", text }] } : { type: "paragraph" })
const cell = (type: string, content: DocumentNode): DocumentNode => ({ type, attrs: { colspan: 1, rowspan: 1 }, content: [content] })
const head = (...texts: string[]): DocumentNode => ({ type: "tableRow", content: texts.map((text) => cell("tableHeader", paragraph(text))) })
const row = (...texts: string[]): DocumentNode => ({ type: "tableRow", content: texts.map((text) => cell("tableCell", paragraph(text))) })
const grid = (...rows: DocumentNode[]): DocumentNode => ({ type: "doc", content: [{ type: "table", content: [head("Actividad", "Horas"), ...rows] }] })
const list = grid(row("", ""))
const fixed = grid(row("Teoría", ""), row("Práctica", ""))

const bodyRows = (document: DocumentNode): number => documentTables(document)[0]!.content!.length - 1
const button = (name: string) => screen.queryByRole("button", { name }) as HTMLButtonElement | null
const click = async (name: string): Promise<void> => {
  fireEvent.click(button(name)!)
  await flush()
}

describe("filas de las tablas en el proyecto de carrera", () => {
  const mount = (value: DocumentNode, template: DocumentNode) => {
    const onValueChange = vi.fn()
    const props = { id: "c", label: "Carga", career: true, template, onValueChange }
    const view = render(<FieldResponseEditor {...props} value={value} />)
    const last = (): DocumentNode => onValueChange.mock.calls.at(-1)![0] as DocumentNode
    return { ...view, onValueChange, last, update: (next: DocumentNode) => view.rerender(<FieldResponseEditor {...props} value={next} />) }
  }

  it("agrega y quita filas, nunca menos de una", async () => {
    const { last, update } = mount(list, list)
    await flush()
    expect(button("Quitar fila 1")!.disabled).toBe(true)
    await click("Agregar fila")
    expect(bodyRows(last())).toBe(2)
    update(last())
    await flush()
    await click("Quitar fila 2")
    expect(bodyRows(last())).toBe(1)
  })

  it("quita la fila elegida y deja los encabezados", async () => {
    const { last } = mount(grid(row("Lectura", "2"), row("Foro", "1")), list)
    await flush()
    await click("Quitar fila 1")
    const text = JSON.stringify(last())
    expect(text).toContain("Foro")
    expect(text).not.toContain("Lectura")
    expect(text).toContain("Actividad")
  })

  it("la fila nueva copia el espacio de respuesta de la fila de la plantilla", async () => {
    const answer: DocumentNode = { type: "paragraph", content: [{ type: "response", attrs: { kind: "una", options: [{ const: "o1", title: "Aula" }], value: null } }] }
    const admin: DocumentNode = grid({ type: "tableRow", content: [cell("tableCell", answer), cell("tableCell", paragraph(""))] })
    const { last } = mount(admin, admin)
    await flush()
    await click("Agregar fila")
    expect(nodesOfType(last(), "response")).toHaveLength(2)
  })

  it("una tabla de filas fijas no ofrece agregar ni quitar filas", async () => {
    mount(fixed, fixed)
    await flush()
    expect(button("Agregar fila")).toBeNull()
    expect(button("Quitar fila 1")).toBeNull()
  })

  it("no pasa de 100 filas", async () => {
    const many = grid(...Array.from({ length: 99 }, () => row("Lectura", "2")))
    mount(many, list)
    await flush()
    expect(button("Agregar fila")!.disabled).toBe(true)
  })
})

describe("el docente con permiso de editar", () => {
  const field = (patch: Record<string, unknown>) =>
    ({ id: "f1", key: "carga", label: "Carga", quien_llena: "carrera", teacher_editable: true, required: true, teacher_edits: true, value: grid(row("Lectura", "2")), ...patch }) as unknown as SyllabusField
  const sections = (item: SyllabusField): SyllabusDetail["sections"] => [{ id: "s1", key: "carga", title: "Carga", description: null, orientation: "portrait", fields: [item] }]

  it("agrega una fila vacía en una tabla que admite filas", async () => {
    const onValueChange = vi.fn()
    render(<SyllabusTeacherForm sections={sections(field({ row_tables: [true] }))} onValueChange={onValueChange} />)
    await vi.waitFor(() => expect(button("Agregar fila")).toBeTruthy())
    await click("Agregar fila")
    const written = onValueChange.mock.calls.at(-1)![1] as DocumentNode
    expect(bodyRows(written)).toBe(2)
    expect(JSON.stringify(documentTables(written)[0]!.content![2])).not.toContain("Lectura")
  })

  it("no la ofrece en una tabla de filas fijas", async () => {
    render(<SyllabusTeacherForm sections={sections(field({}))} />)
    await vi.waitFor(() => expect(screen.getByRole("table", { name: "Carga" })).toBeTruthy())
    await flush()
    expect(button("Agregar fila")).toBeNull()
  })
})
