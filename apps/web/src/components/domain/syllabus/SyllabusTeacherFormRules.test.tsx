import { act, fireEvent, screen } from "@testing-library/react"
import { useState } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { SyllabusDetail } from "@/api/syllabi"
import { SyllabusTeacherForm } from "@/components/domain/syllabus/SyllabusTeacherForm"
import { flush, renderWithProviders } from "@/test/render"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

type Section = SyllabusDetail["sections"][number]

const response = (attrs: Record<string, unknown>): DocumentNode => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { options: [], value: null, ...attrs } as never }] }] })
const section = (id: string, title: string, attrs: Record<string, unknown>, required = true): Section =>
  ({
    id, key: id, title, description: null, orientation: "portrait",
    fields: [{ id: `f-${id}`, key: `k-${id}`, label: title, quien_llena: "docente", teacher_editable: true, required: false, template: response({ required, ...attrs }), value: response({ required, ...attrs }) }],
  }) as Section
const EMAIL = { kind: "texto", singleLine: true, textRule: "correo", textMessage: "Escriba su correo de la UEB" }
const HOURS = { type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "numero", options: [], value: null, id: "horas", minValue: 2, maxValue: 5 } }] }] }] }] }

const mount = (first: Section) => {
  const Harness = () => {
    const [sections, setSections] = useState([first, section("s2", "Segunda", { kind: "texto", singleLine: true })])
    return (
      <SyllabusTeacherForm
        sections={sections}
        sequential
        onValueChange={(field, value) => setSections((held) => held.map((item) => ({ ...item, fields: item.fields.map((own) => (own.id === field.id ? { ...own, value } : own)) })))}
      />
    )
  }
  return renderWithProviders(<Harness />)
}
const type = (element: HTMLElement, value: string): void => {
  act(() => element.focus())
  fireEvent.change(element, { target: { value } })
}
const leave = (element: HTMLElement): void => act(() => element.blur())
const next = (): boolean => fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
const open = (): string | null => document.querySelector("section.teacher-form")!.id

describe("una respuesta fuera de su regla", () => {
  beforeEach(() => {
    window.HTMLElement.prototype.scrollIntoView = vi.fn()
  })

  it("no se marca mientras se escribe, sino al salir del campo, con el mensaje de Administración", async () => {
    const { container } = mount(section("s1", "Correo", EMAIL))
    await flush()
    const input = screen.getByRole("textbox", { name: "Correo" })
    type(input, "ana@")
    expect(container.textContent).not.toContain("Escriba su correo de la UEB")
    expect(input).not.toHaveAttribute("aria-invalid")

    leave(input)
    expect(container.textContent).toContain("Escriba su correo de la UEB")
    expect(input).toHaveAttribute("aria-invalid", "true")

    type(input, "ana@ueb")
    expect(input).not.toHaveAttribute("aria-invalid")
    type(input, "ana@ueb.edu.ec")
    leave(input)
    expect(input).not.toHaveAttribute("aria-invalid")
  })

  it("«Siguiente» no avanza, no da la sección por completa y lleva al campo", async () => {
    const { container } = mount(section("s1", "Cupos", { kind: "numero", minValue: 10, maxValue: 40 }, false))
    await flush()
    const input = screen.getByRole("textbox", { name: "Cupos" })
    type(input, "5")
    next()
    expect(open()).toBe("section-s1")
    expect(container.textContent).toContain("Escriba un número entero del 10 al 40")
    expect(screen.getByRole("tab", { name: /Segunda/ })).toHaveAttribute("data-locked")
    expect(container.querySelector(".lucide-check")).toBeNull()
    expect(input).toHaveFocus()

    type(input, "15")
    next()
    expect(open()).toBe("section-s2")
  })

  it("en una tabla marca la celda con su mensaje al salir de ella", async () => {
    const { container } = mount(section("s1", "Horas", { kind: "tabla", table: HOURS }))
    await flush()
    const input = container.querySelector<HTMLInputElement>("td input")!
    type(input, "9")
    expect(container.querySelector("[data-missing-cell]")).toBeNull()
    leave(input)
    expect(container.querySelector("td[data-missing-cell]")!.textContent).toBe("Escriba un número entero del 2 al 5")
    expect(input).toHaveAttribute("aria-invalid", "true")
    expect(document.getElementById(input.getAttribute("aria-describedby")!)!.textContent).toBe("Escriba un número entero del 2 al 5")

    next()
    expect(open()).toBe("section-s1")
    type(input, "4")
    leave(input)
    expect(container.querySelector("[data-missing-cell]")).toBeNull()
    next()
    expect(open()).toBe("section-s2")
  })
})
