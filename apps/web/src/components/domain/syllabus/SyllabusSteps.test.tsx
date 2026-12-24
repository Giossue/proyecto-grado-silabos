import { act, fireEvent, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import type { SyllabusDetail } from "@/api/syllabi"
import { stepName } from "@/components/domain/syllabus/SyllabusSteps"
import { SyllabusTeacherForm } from "@/components/domain/syllabus/SyllabusTeacherForm"
import { flush, renderWithProviders } from "@/test/render"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

type Section = SyllabusDetail["sections"][number]
const text = (value: string): DocumentNode => ({ type: "doc", content: [{ type: "paragraph", content: value ? [{ type: "text", text: value }] : [] }] })
const section = (id: string, title: string, value: string): Section => ({
  id, key: id, title, description: null, orientation: "portrait",
  fields: [{ id: `f-${id}`, key: `k-${id}`, label: title, quien_llena: "docente", teacher_editable: true, required: true, template: text(""), value: text(value) }],
}) as Section
const SECTIONS = [section("s1", "1. Identidad", "Listo"), section("s2", "2. Objetivos", "Listo"), section("s3", "3. Evaluación", ""), section("s4", "4. Bibliografía", "")]
const circles = (): string[] => screen.getAllByRole("tab").map((tab) => tab.querySelector("[data-step-number]")!.textContent!)
const checked = (): boolean[] => screen.getAllByRole("tab").map((tab) => tab.querySelector(".lucide-check") !== null)

describe("pasos de las secciones del sílabo", () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("el número del título va en el círculo y no se repite en el nombre", () => {
    expect(stepName("9. Relación con el perfil", 3)).toEqual({ number: "9", name: "Relación con el perfil" })
    expect(stepName("Bibliografía", 3)).toEqual({ number: "4", name: "Bibliografía" })
    expect(stepName("2 horas de práctica", 0)).toEqual({ number: "1", name: "2 horas de práctica" })
  })

  it("la abierta va marcada, las completas llevan un visto y las que siguen a la incompleta llevan candado y no se abren", async () => {
    const onActiveChange = vi.fn()
    renderWithProviders(<SyllabusTeacherForm sections={SECTIONS} sequential active="s1" onActiveChange={onActiveChange} />)
    await flush()

    expect(circles()).toEqual(["1", "", "3", "4"])
    expect(checked()).toEqual([false, true, false, false])
    expect(screen.getAllByRole("tab").map((tab) => tab.hasAttribute("disabled"))).toEqual([false, false, false, true])
    expect(screen.getAllByRole("tab").map((tab) => tab.querySelector(".lucide-lock") !== null)).toEqual([false, false, false, true])
    fireEvent.mouseDown(screen.getByRole("tab", { name: /^2\. Objetivos/ }), { button: 0 })
    expect(onActiveChange).toHaveBeenCalledWith("s2")
  })

  it("una sección con algo por corregir muestra su número rojo y no el visto", async () => {
    renderWithProviders(<SyllabusTeacherForm sections={SECTIONS} sequential active="s1" errors={(id) => (id === "f-s2" ? ["Falta"] : [])} />)
    await flush()

    expect(checked()).toEqual([false, false, false, false])
    expect(screen.getByRole("tab", { name: /^2\. Objetivos/ }).querySelector("[data-missing-count]")).toHaveTextContent("1 por completar")
  })

  it("«Siguiente» con algo vacío lleva el cursor a donde se escribe, no al botón «Negrita»", async () => {
    renderWithProviders(<SyllabusTeacherForm sections={SECTIONS} sequential active="s3" />)
    await flush()
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }))
    await flush()

    expect(screen.getByRole("textbox", { name: "3. Evaluación" })).toHaveFocus()
    expect(screen.queryByRole("tooltip")).toBeNull()
  })

  it("sin orden obligatorio no hay vistos ni secciones cerradas", async () => {
    renderWithProviders(<SyllabusTeacherForm sections={SECTIONS} />)
    await flush()

    expect(circles()).toEqual(["1", "2", "3", "4"])
    expect(screen.getAllByRole("tab").some((tab) => tab.hasAttribute("disabled"))).toBe(false)
  })

  it("si no caben todas, las flechas corren la tira sin cambiar de sección", async () => {
    vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(1000)
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(400)
    const onActiveChange = vi.fn()
    renderWithProviders(<SyllabusTeacherForm sections={SECTIONS} active="s1" onActiveChange={onActiveChange} />)
    await flush()
    const strip = screen.getByRole("tablist", { name: "Secciones del sílabo" })
    const scroll = vi.fn()
    Object.assign(strip, { scrollTo: scroll })
    await act(async () => {
      fireEvent.scroll(strip)
    })

    expect(screen.getByRole("button", { name: "Secciones anteriores" })).toHaveClass("invisible")
    fireEvent.click(screen.getByRole("button", { name: "Más secciones" }))
    expect(scroll).toHaveBeenCalledWith(expect.objectContaining({ left: 400 }))
    expect(onActiveChange).not.toHaveBeenCalled()
  })
})
