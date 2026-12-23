import { fireEvent, screen, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { FacultyCards } from "@/components/domain/academic/FacultyCards"
import { cameFromFaculty, facultyWindowToOpen, rememberCareerOrigin, reopenOnReturn } from "@/lib/facultyWindow"
import { flush, renderWithProviders } from "@/test/render"
import type { AcademicStructureProps } from "@/types/academic"

vi.mock("@/api/academic", () => ({ updateAcademicRecord: vi.fn(), setAcademicRecordStatus: vi.fn(), deleteAcademicRecord: vi.fn() }))

const catalogs = {
  faculties: [
    { id: "f2", nombre: "Salud", activo: false, logo_url: null },
    { id: "f1", nombre: "Ciencias", activo: true, logo_url: "/logos/f1.png" },
  ],
  careers: [
    { id: "c1", faculty_id: "f1", coordinator: null, code: "SW", name: "Software", cycle_count: 9, active: true },
    { id: "c2", faculty_id: "f1", coordinator: null, code: "RD", name: "Redes", cycle_count: 9, active: true },
  ],
  periods: [],
} as AcademicStructureProps["catalogs"]

const cards = (): HTMLElement[] => within(screen.getByRole("list", { name: "Facultades" })).getAllByRole("listitem")

describe("FacultyCards", () => {
  beforeEach(() => {
    window.sessionStorage.clear()
    window.history.replaceState(null, "")
  })

  it("muestra una tarjeta por facultad, por nombre, con su logo, cuántas carreras tiene y si está inactiva", () => {
    renderWithProviders(<FacultyCards catalogs={catalogs} onChanged={vi.fn()} />)

    expect(cards().map((card) => card.querySelector(".font-medium")?.textContent)).toEqual(["Ciencias", "Salud"])
    expect(cards()[0]!.querySelector("img")?.getAttribute("src")).toBe("/logos/f1.png")
    expect(cards()[0]!.textContent).toContain("2 carreras")
    expect(cards()[1]!.querySelector("img")).toBeNull()
    expect(cards()[1]!.textContent).toContain("Sin carreras")
    expect(cards()[1]!.textContent).toContain("Inactiva")
  })

  const careersOf = (faculty: string): HTMLElement | null => screen.queryByRole("list", { name: `Carreras de ${faculty}` })

  it("«Ver» lista las carreras de la facultad y cada una lleva a la suya, sin identificadores en la dirección", async () => {
    renderWithProviders(<FacultyCards catalogs={catalogs} onChanged={vi.fn()} />)

    fireEvent.click(screen.getByRole("button", { name: "Ver las carreras de Ciencias" }))
    await flush()

    const links = within(careersOf("Ciencias")!).getAllByRole("link")
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["Redes", "/admin/facultades-y-carreras/carreras/rd/datos"],
      ["Software", "/admin/facultades-y-carreras/carreras/sw/datos"],
    ])
    links[1]!.addEventListener("click", (event) => event.preventDefault())
    fireEvent.click(links[1]!)
    expect(cameFromFaculty()).toBe(true)
  })

  it("al volver desde una carrera la ventana de su facultad sigue abierta, y «Cerrar» la olvida", async () => {
    rememberCareerOrigin("f1")
    reopenOnReturn()
    renderWithProviders(<FacultyCards catalogs={catalogs} onChanged={vi.fn()} />)
    await flush()
    expect(careersOf("Ciencias")).not.toBeNull()

    fireEvent.click(screen.getAllByRole("button", { name: "Cerrar" }).at(-1)!)
    await flush()

    expect(careersOf("Ciencias")).toBeNull()
    expect(facultyWindowToOpen()).toBeNull()
  })

  it("con la flecha «atrás» del navegador la ventana vuelve a salir; desde el menú, no", async () => {
    window.history.replaceState({ facultyWindow: "f1" }, "")
    const back = renderWithProviders(<FacultyCards catalogs={catalogs} onChanged={vi.fn()} />)
    await flush()
    expect(careersOf("Ciencias")).not.toBeNull()
    back.unmount()

    window.history.replaceState(null, "")
    rememberCareerOrigin("f1")
    renderWithProviders(<FacultyCards catalogs={catalogs} onChanged={vi.fn()} />)
    await flush()
    expect(careersOf("Ciencias")).toBeNull()
  })

  it("la tarjeta resalta su borde al pasar el cursor, pero no se abre al pulsarla: solo con el ojo", async () => {
    renderWithProviders(<FacultyCards catalogs={catalogs} onChanged={vi.fn()} />)
    const card = screen.getByText("Ciencias").closest("[data-slot=card]")!
    expect(card).toHaveClass("hover:ring-primary-readable")
    expect(card).not.toHaveClass("cursor-pointer")
    fireEvent.click(card)
    await flush()
    expect(careersOf("Ciencias")).toBeNull()
  })

  it("«Ver» en una facultad sin carreras lo dice", async () => {
    renderWithProviders(<FacultyCards catalogs={catalogs} onChanged={vi.fn()} />)

    fireEvent.click(screen.getByRole("button", { name: "Ver las carreras de Salud" }))
    await flush()

    expect(screen.getByRole("dialog").textContent).toContain("Esta facultad no tiene carreras")
  })

  it("«Editar» abre la edición de esa facultad, sin pasar por la vista de solo lectura", async () => {
    renderWithProviders(<FacultyCards catalogs={catalogs} onChanged={vi.fn()} />)

    fireEvent.click(screen.getByRole("button", { name: "Editar la facultad Ciencias" }))
    await flush()

    expect(screen.getAllByRole("dialog")).toHaveLength(1)
    const name = document.body.querySelector<HTMLInputElement>("#edit-name-f1")!
    expect(name.value).toBe("Ciencias")
    expect(name.disabled).toBe(false)
  })

  it("busca por nombre y filtra por estado", async () => {
    renderWithProviders(<FacultyCards catalogs={catalogs} onChanged={vi.fn()} />)
    const names = (): string[] => cards().map((card) => card.querySelector(".font-medium")?.textContent ?? "")

    fireEvent.change(screen.getByLabelText("Buscar facultad"), { target: { value: "sal" } })
    await flush()
    expect(names()).toEqual(["Salud"])

    fireEvent.change(screen.getByLabelText("Buscar facultad"), { target: { value: "zzz" } })
    await flush()
    expect(screen.queryByRole("list", { name: "Facultades" })).toBeNull()
    expect(document.body.textContent).toContain("Ninguna facultad coincide con la búsqueda")

    fireEvent.click(screen.getByRole("button", { name: "Quitar filtros" }))
    await flush()
    expect(screen.getByLabelText("Estado").textContent).toBe("Todos los estados")
    fireEvent.click(screen.getByLabelText("Estado"))
    await flush()
    fireEvent.click(screen.getByRole("option", { name: "Inactiva" }))
    await flush()
    expect(names()).toEqual(["Salud"])
  })

  it("sin facultades lo dice", () => {
    renderWithProviders(<FacultyCards catalogs={{ ...catalogs, faculties: [], careers: [] }} onChanged={vi.fn()} />)

    expect(document.body.textContent).toContain("No existen facultades registradas")
  })
})
