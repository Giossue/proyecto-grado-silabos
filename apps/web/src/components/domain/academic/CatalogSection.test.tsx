import { fireEvent, screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { CatalogSection } from "@/components/domain/academic/CatalogSection"
import { flush, renderWithProviders } from "@/test/render"
import type { AcademicStructureProps } from "@/types/academic"

vi.mock("@/api/academic", () => ({ updateAcademicRecord: vi.fn(), setAcademicRecordStatus: vi.fn(), deleteAcademicRecord: vi.fn() }))

type Catalogs = AcademicStructureProps["catalogs"]

const catalogs = {
  faculties: [
    { id: "f1", nombre: "Ciencias", activo: true, logo_url: "/logos/f1.png" },
    { id: "f2", nombre: "Salud", activo: false, logo_url: null },
  ],
  careers: [{ id: "c1", faculty_id: "f1", coordinator: null, code: "SW", name: "Software", cycle_count: 9, active: true }],
  periods: [],
} as Catalogs

const more = {
  ...catalogs,
  careers: [
    ...catalogs.careers,
    { id: "c2", faculty_id: "f2", coordinator: null, code: "EN", name: "Enfermería", cycle_count: 9, active: false },
    { id: "c3", faculty_id: "f1", coordinator: null, code: "AD", name: "Administración", cycle_count: 9, active: true },
  ],
} as Catalogs

const renderCards = (value: Catalogs = catalogs) => renderWithProviders(<CatalogSection catalogs={value} onChanged={vi.fn()} />)
const cards = (): HTMLElement[] => [...document.body.querySelectorAll<HTMLElement>('[data-slot="career-card"]')]
const names = (): string[] => cards().map((card) => card.querySelector("button")!.textContent!)
const facultyField = (id: string) => document.body.querySelector<HTMLInputElement>(`#edit-name-${id}`)
const careerField = () => document.body.querySelector<HTMLInputElement>("#edit-code-c1")

describe("CatalogSection", () => {
  it("muestra una tarjeta por carrera, con el logo de su facultad, su código, su facultad y si está inactiva", () => {
    renderCards(more)

    expect(within(screen.getByRole("list", { name: "Carreras" })).getAllByRole("listitem")).toHaveLength(3)
    expect(names()).toEqual(["Administración", "Software", "Enfermería"])
    expect(cards()[1]!.querySelector("img")?.getAttribute("src")).toBe("/logos/f1.png")
    expect(cards()[1]!.textContent).toContain("SW · Ciencias")
    expect(cards()[2]!.querySelector("img")).toBeNull()
    expect(cards()[2]!.textContent).toContain("EN · Salud")
    expect(cards()[2]!.textContent).toContain("Inactiva")
    expect(cards()[1]!.textContent).not.toContain("Inactiva")
    expect(document.querySelector("table")).toBeNull()
  })

  it("pulsar la tarjeta o el nombre de una carrera abre la ficha de la carrera, no la de su facultad", async () => {
    renderCards()

    fireEvent.click(cards()[0]!)
    await flush()
    expect(careerField()!.value).toBe("SW")
    expect(facultyField("f1")).toBeNull()

    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" })
    await flush()
    fireEvent.click(screen.getByRole("button", { name: "Software" }))
    await flush()
    expect(careerField()!.value).toBe("SW")
  })

  it("cada carrera activa ofrece «Abrir carrera», que lleva a su malla sin abrir la ficha", async () => {
    renderCards(more)

    expect(screen.getAllByRole("link").map((link) => link.getAttribute("aria-label"))).toEqual(["Abrir carrera Administración", "Abrir carrera Software"])
    const open = screen.getByRole("link", { name: "Abrir carrera Software" })
    expect(open.textContent).toBe("Abrir carrera")
    expect(open.getAttribute("href")).toBe("/admin/carreras/sw/malla")

    fireEvent.click(open)
    await flush()
    expect(careerField()).toBeNull()
  })

  it("busca por carrera, por código o por facultad", async () => {
    renderCards(more)
    const search = screen.getByLabelText("Buscar facultad o carrera")

    fireEvent.change(search, { target: { value: "cien" } })
    await flush()
    expect(names()).toEqual(["Administración", "Software"])

    fireEvent.change(search, { target: { value: "salud" } })
    await flush()
    expect(names()).toEqual(["Enfermería"])

    fireEvent.change(search, { target: { value: "sw" } })
    await flush()
    expect(names()).toEqual(["Software"])

    fireEvent.change(search, { target: { value: "zzz" } })
    await flush()
    expect(cards()).toEqual([])
    expect(document.body.textContent).toContain("Ninguna carrera coincide con la búsqueda")
  })

  it("filtra por facultad y por estado, y «Quitar filtros» vuelve a mostrarlas todas", async () => {
    renderCards(more)

    expect(screen.getByLabelText("Facultad").textContent).toBe("Todas las facultades")
    expect(screen.getByLabelText("Estado").textContent).toBe("Todos los estados")

    fireEvent.click(screen.getByLabelText("Facultad"))
    await flush()
    fireEvent.click(screen.getByRole("option", { name: "Salud" }))
    await flush()
    expect(names()).toEqual(["Enfermería"])

    fireEvent.click(screen.getByRole("button", { name: "Quitar filtros" }))
    await flush()
    fireEvent.click(screen.getByLabelText("Estado"))
    await flush()
    fireEvent.click(screen.getByRole("option", { name: "Activa" }))
    await flush()
    expect(names()).toEqual(["Administración", "Software"])
  })

  it("sin carreras lo dice", () => {
    renderCards({ ...catalogs, careers: [] })

    expect(document.body.textContent).toContain("No existen carreras registradas")
  })
})
