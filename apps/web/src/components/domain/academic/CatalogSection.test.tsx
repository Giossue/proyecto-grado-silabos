import { fireEvent, screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { CatalogSection } from "@/components/domain/academic/CatalogSection"
import { cameFromFaculty, rememberCareerOrigin } from "@/lib/facultyWindow"
import { flush, renderWithProviders } from "@/test/render"
import type { AcademicStructureProps } from "@/types/academic"

vi.mock("next/navigation", () => import("@/test/nextNavigation"))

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
const rows = (): HTMLElement[] => [...document.body.querySelectorAll<HTMLElement>("tbody tr")]
const names = (): string[] => rows().map((row) => row.querySelector("a")!.textContent!)

describe("CatalogSection", () => {
  it("al abrir la lista se olvida la facultad de la que se venía", () => {
    rememberCareerOrigin("f1")
    renderCards()

    expect(cameFromFaculty()).toBe(false)
  })

  it("lista las carreras en una tabla: carrera, facultad y estado, sin logo ni código", () => {
    renderCards()

    expect(document.querySelector("ul[aria-label='Carreras']")).toBeNull()
    expect(document.querySelector("img")).toBeNull()
    expect(names()).toEqual(["Administración", "Software", "Enfermería"])
    expect(rows().map((row) => [...row.querySelectorAll("td")].map((cell) => cell.textContent))).toEqual([
      ["Administración", "Ciencias", "Activa"],
      ["Software", "Ciencias", "Activa"],
      ["Enfermería", "Salud", "Inactiva"],
    ])
  })

  it("la fila abre los datos de la carrera, esté activa o inactiva, sin ventana", () => {
    renderCards()

    expect(screen.getByRole("link", { name: "Abrir la carrera Software" }).getAttribute("href")).toBe("/admin/facultades-y-carreras/carreras/sw/datos")
    expect(screen.getByRole("link", { name: "Abrir la carrera Enfermería" }).getAttribute("href")).toBe("/admin/facultades-y-carreras/carreras/en/datos")
    expect(screen.getAllByRole("link")).toHaveLength(3)
    fireEvent.click(screen.getByRole("link", { name: "Abrir la carrera Software" }))
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("ordena por la columna que se pulsa", async () => {
    renderCards()

    fireEvent.click(within(screen.getByRole("table")).getByRole("button", { name: /Carrera/ }))
    await flush()
    expect(names()).toEqual(["Administración", "Enfermería", "Software"])

    fireEvent.click(within(screen.getByRole("table")).getByRole("button", { name: /Carrera/ }))
    await flush()
    expect(names()).toEqual(["Software", "Enfermería", "Administración"])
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
    expect(rows().map((row) => row.textContent)).toEqual(["Ninguna carrera coincide con la búsqueda"])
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
