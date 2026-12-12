import { fireEvent, screen, within } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { CatalogSection } from "@/components/domain/academic/CatalogSection"
import { flush, renderWithProviders } from "@/test/render"
import type { AcademicStructureProps } from "@/types/academic"

type Catalogs = AcademicStructureProps["catalogs"]

const catalogs = {
  faculties: [
    { id: "f1", nombre: "Ciencias", activo: true, logo_url: "/logos/f1.png" },
    { id: "f2", nombre: "Salud", activo: false, logo_url: null },
  ],
  careers: [
    { id: "c1", faculty_id: "f1", coordinator: null, code: "SW", name: "Software", cycle_count: 9, active: true },
    { id: "c2", faculty_id: "f2", coordinator: null, code: "EN", name: "Enfermería", cycle_count: 9, active: false },
    { id: "c3", faculty_id: "f1", coordinator: null, code: "AD", name: "Administración", cycle_count: 9, active: true },
  ],
  periods: [],
} as Catalogs

const renderCards = (value: Catalogs = catalogs) => renderWithProviders(<CatalogSection catalogs={value} />)
const cards = (): HTMLElement[] => [...document.body.querySelectorAll<HTMLElement>('[data-slot="career-card"]')]
const names = (): string[] => cards().map((card) => card.querySelector(".font-medium")!.textContent!)

describe("CatalogSection", () => {
  it("muestra una tarjeta por carrera, con el logo y el nombre de su facultad y si está inactiva, sin su código", () => {
    renderCards()

    expect(within(screen.getByRole("list", { name: "Carreras" })).getAllByRole("listitem")).toHaveLength(3)
    expect(names()).toEqual(["Administración", "Software", "Enfermería"])
    expect(cards()[1]!.querySelector("img")?.getAttribute("src")).toBe("/logos/f1.png")
    expect(cards()[1]!.textContent).toBe("SoftwareCiencias")
    expect(cards()[2]!.querySelector("img")).toBeNull()
    expect(cards()[2]!.textContent).toBe("EnfermeríaSaludInactiva")
    expect(document.querySelector("table")).toBeNull()
  })

  it("la tarjeta abre la página de la carrera: la malla si está activa y sus datos si está inactiva, sin ventana", () => {
    renderCards()

    expect(screen.getByRole("link", { name: "Abrir la carrera Software" }).getAttribute("href")).toBe("/admin/carreras/sw/malla")
    expect(screen.getByRole("link", { name: "Abrir la carrera Enfermería" }).getAttribute("href")).toBe("/admin/carreras/en/datos")
    expect(screen.getAllByRole("link")).toHaveLength(3)
    fireEvent.click(screen.getByRole("link", { name: "Abrir la carrera Software" }))
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("busca por carrera o por facultad, no por el código que ya no se muestra", async () => {
    renderCards()
    const search = screen.getByLabelText("Buscar facultad o carrera")

    fireEvent.change(search, { target: { value: "cien" } })
    await flush()
    expect(names()).toEqual(["Administración", "Software"])

    fireEvent.change(search, { target: { value: "salud" } })
    await flush()
    expect(names()).toEqual(["Enfermería"])

    fireEvent.change(search, { target: { value: "sw" } })
    await flush()
    expect(cards()).toEqual([])
    expect(document.body.textContent).toContain("Ninguna carrera coincide con la búsqueda")
  })

  it("filtra por facultad y por estado, y «Quitar filtros» vuelve a mostrarlas todas", async () => {
    renderCards()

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
