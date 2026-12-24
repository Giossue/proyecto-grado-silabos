import { screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { SyllabusDetail } from "@/api/syllabi"
import { SyllabusTeacherForm } from "@/components/domain/syllabus/SyllabusTeacherForm"
import { flush, renderWithProviders } from "@/test/render"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

type Section = SyllabusDetail["sections"][number]
const text = (value: string): DocumentNode => ({ type: "doc", content: [{ type: "paragraph", content: value ? [{ type: "text", text: value }] : [] }] })
const section = (id: string, title: string, value: string): Section => ({
  id, key: id, title, description: null, orientation: "portrait",
  fields: [{ id: `f-${id}`, key: `k-${id}`, label: title, quien_llena: "docente", teacher_editable: true, required: true, template: text(""), value: text(value) }],
}) as Section
const SECTIONS = [section("s1", "1. Identidad", "Listo"), section("s2", "2. Objetivos", ""), section("s3", "3. Bibliografía", "")]

describe("secciones del sílabo en celular", () => {
  beforeEach(() => {
    vi.spyOn(window, "matchMedia").mockImplementation((query: string) => ({ matches: query.includes("width < 40rem"), media: query, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList)
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("son un desplegable con la sección abierta, que cambia de sección al elegir otra", async () => {
    const user = userEvent.setup()
    const { container } = renderWithProviders(<SyllabusTeacherForm sections={SECTIONS} />)
    await flush()

    expect(screen.queryByRole("tablist")).toBeNull()
    const picker = screen.getByRole("combobox", { name: "Secciones del sílabo" })
    expect(picker).toHaveTextContent("1. Identidad")
    await user.click(picker)
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["1. Identidad", "2. Objetivos", "3. Bibliografía"])
    await user.click(screen.getByRole("option", { name: "2. Objetivos" }))

    expect(screen.getByRole("combobox", { name: "Secciones del sílabo" })).toHaveTextContent("2. Objetivos")
    expect(container.querySelector("section.teacher-form")).toHaveAttribute("id", "section-s2")
    expect(container.querySelector("section.teacher-form")).toHaveAttribute("aria-label", "2. Objetivos")
  })

  it("las que siguen a una sección incompleta salen con candado y lo que falta lleva su número", async () => {
    const user = userEvent.setup()
    renderWithProviders(<SyllabusTeacherForm sections={SECTIONS} sequential errors={(id) => (id === "f-s2" ? ["Falta"] : [])} />)
    await flush()
    await user.click(screen.getByRole("combobox", { name: "Secciones del sílabo" }))

    const [first, second, third] = screen.getAllByRole("option")
    expect(first).not.toHaveAttribute("aria-disabled")
    expect(within(second!).getByText("1")).toHaveAttribute("data-missing-count")
    expect(third).toHaveAttribute("aria-disabled", "true")
    expect(third!.querySelector(".lucide-lock")).not.toBeNull()
  })
})
