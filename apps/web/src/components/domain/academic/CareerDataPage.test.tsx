import { fireEvent, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { setAcademicRecordStatus, updateAcademicRecord } from "@/api/academic"
import { ApiError } from "@/api/client"
import { CareerDataPage, InactiveCareerNotice, type AdminCareerRecord } from "@/components/domain/academic/CareerDataPage"
import { toast } from "@/lib/toast"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"
import type { CatalogRecord } from "@/types/academic"

vi.mock("next/navigation", () => import("@/test/nextNavigation"))
vi.mock("@/api/academic", () => ({ updateAcademicRecord: vi.fn(), setAcademicRecordStatus: vi.fn() }))
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const faculties: CatalogRecord[] = [
  { id: "11111111-1111-4111-8111-111111111111", nombre: "Ciencias", activo: true, logo_url: null },
  { id: "22222222-2222-4222-8222-222222222222", nombre: "Salud", activo: true, logo_url: null },
  { id: "33333333-3333-4333-8333-333333333333", nombre: "Antigua", activo: false, logo_url: null },
]
const career: AdminCareerRecord = { id: "c1", faculty_id: "11111111-1111-4111-8111-111111111111", coordinator: null, code: "SW", name: "Software", cycle_count: 9, active: true, deactivate_block: null, deactivate_users: { coordinators: 1, teachers: 12 }, lock_reason: null }

const show = (record: Partial<AdminCareerRecord> = {}) => renderWithProviders(<CareerDataPage career={{ ...career, ...record }} faculties={faculties} />)
const input = (id: string): HTMLInputElement => document.body.querySelector<HTMLInputElement>(`#${id}`)!
const saveButton = (): HTMLButtonElement => screen.getByRole("button", { name: "Guardar cambios" })
const rows = (): string[] => [...document.body.querySelectorAll("dl > div")].map((row) => `${row.querySelector("dt")!.textContent} | ${row.querySelector("dd")!.textContent}`)
const edit = async (): Promise<void> => {
  fireEvent.click(screen.getByRole("button", { name: "Editar datos" }))
  await flush()
}
const sent = (): Record<string, string> => Object.fromEntries([...(vi.mocked(updateAcademicRecord).mock.calls.at(-1)![2] as FormData).entries()].map(([key, value]) => [key, String(value)]))

beforeEach(() => {
  navigation.reset("/admin/facultades-y-carreras/carreras/sw/datos")
  vi.mocked(updateAcademicRecord).mockReset().mockResolvedValue({ message: "Datos institucionales actualizados." })
  vi.mocked(setAcademicRecordStatus).mockReset().mockResolvedValue({ message: "Registro desactivado sin borrar su historial." })
  vi.mocked(toast.success).mockReset()
})

describe("CareerDataPage", () => {
  it("muestra los datos de la carrera en una lista, con «Desactivar carrera» y «Editar datos» arriba, sin ventana", async () => {
    show()
    await flush()

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Datos de Software")
    expect(screen.getByRole("tab", { name: "Datos" })).toHaveAttribute("aria-selected", "true")
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(rows()).toEqual(["Facultad asociada | Ciencias", "Nombre de carrera | Software", "Código de carrera | SW", "Estado | Activa"])
    expect(document.body.querySelector("input")).toBeNull()
    expect(screen.getByRole("button", { name: "Desactivar carrera" })).toBeEnabled()
    expect(screen.queryByRole("button", { name: "Guardar cambios" })).toBeNull()
  })

  it("«Editar datos» cambia los valores por campos en el mismo lugar; «Guardar cambios» se activa al cambiar algo y «Cancelar» vuelve sin guardar", async () => {
    show()
    await flush()
    await edit()

    expect(screen.queryByRole("button", { name: "Editar datos" })).toBeNull()
    expect(screen.queryByRole("button", { name: "Desactivar carrera" })).toBeNull()
    expect(screen.getByLabelText(/Facultad asociada/).textContent).toBe("Ciencias")
    expect(input("career-name").value).toBe("Software")
    expect(input("career-code").value).toBe("SW")
    expect(saveButton().disabled).toBe(true)

    fireEvent.click(screen.getByLabelText(/Facultad asociada/))
    await flush()
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["Ciencias", "Salud"])
    fireEvent.keyDown(screen.getAllByRole("option")[0]!, { key: "Escape" })
    await flush()

    fireEvent.change(input("career-name"), { target: { value: "Ingeniería de Software" } })
    await flush()
    expect(saveButton().disabled).toBe(false)

    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }))
    await flush()
    expect(rows()[1]).toBe("Nombre de carrera | Software")
    expect(updateAcademicRecord).not.toHaveBeenCalled()
  })

  it("guarda la facultad, el nombre y el código, y se queda en la misma dirección si el código no cambia", async () => {
    show()
    await flush()
    await edit()
    fireEvent.change(input("career-name"), { target: { value: "Ingeniería de Software" } })
    fireEvent.click(saveButton())
    await flush()

    expect(updateAcademicRecord).toHaveBeenCalledWith("carrera", "c1", expect.any(FormData))
    expect(sent()).toEqual({ faculty_id: "11111111-1111-4111-8111-111111111111", nombre: "Ingeniería de Software", code: "SW" })
    expect(toast.success).toHaveBeenCalledWith("Datos institucionales actualizados.")
    expect(navigation.replace).not.toHaveBeenCalled()
  })

  it("al cambiar el código lleva a la dirección nueva de la carrera", async () => {
    show()
    await flush()
    await edit()
    fireEvent.change(input("career-code"), { target: { value: "ISW" } })
    fireEvent.click(saveButton())
    await flush()

    expect(sent().code).toBe("ISW")
    expect(navigation.replace).toHaveBeenCalledWith("/admin/facultades-y-carreras/carreras/isw/datos")
  })

  it("muestra bajo su campo el error que devuelve el servidor", async () => {
    vi.mocked(updateAcademicRecord).mockRejectedValueOnce(new ApiError("Datos inválidos", 422, { code: ["Ya existe una carrera con ese código."] }))
    show()
    await flush()
    await edit()
    fireEvent.change(input("career-code"), { target: { value: "EN" } })
    fireEvent.click(saveButton())
    await flush()

    expect(input("career-code").closest('[data-slot="field"]')!.textContent).toContain("Ya existe una carrera con ese código")
    expect(navigation.replace).not.toHaveBeenCalled()
  })

  it("se desactiva con confirmación, que dice cuántos usuarios se retirarán", async () => {
    show()
    await flush()
    expect(document.body.textContent).toContain("Activa")
    fireEvent.click(screen.getByRole("button", { name: "Desactivar carrera" }))
    await flush()

    expect(screen.getByRole("dialog").textContent).toContain(
      "«Software» dejará de participar en nuevos procesos de sílabos. Se retirarán 1 coordinador y 12 docentes de esta carrera; quien tenga rol en otra carrera lo conserva. Su historial se conserva y podrá reactivarla después",
    )
    fireEvent.click(screen.getByRole("button", { name: "Desactivar" }))
    await flush()

    expect(setAcademicRecordStatus).toHaveBeenCalledWith("carrera", "c1", false)
    expect(toast.success).toHaveBeenCalledWith("Registro desactivado sin borrar su historial.")
  })

  it("con un proceso de sílabos en curso no se puede desactivar y dice por qué", async () => {
    show({ deactivate_block: "La carrera participa en un proceso de sílabos en curso. Espere a que se cierre." })
    await flush()

    expect(screen.getByRole("button", { name: "Desactivar carrera" })).toBeDisabled()
    expect(document.body.textContent).toContain("La carrera participa en un proceso de sílabos en curso. Espere a que se cierre.")
  })

  it("una carrera inactiva se reactiva desde aquí", async () => {
    vi.mocked(setAcademicRecordStatus).mockResolvedValueOnce({ message: "Registro reactivado." })
    show({ active: false })
    await flush()
    expect(document.body.textContent).toContain("Inactiva")
    fireEvent.click(screen.getByRole("button", { name: "Reactivar carrera" }))
    await flush()

    expect(screen.getByRole("dialog").textContent).toContain("«Software» volverá a participar en los próximos procesos de sílabos")
    fireEvent.click(screen.getByRole("button", { name: "Reactivar" }))
    await flush()
    expect(setAcademicRecordStatus).toHaveBeenCalledWith("carrera", "c1", true)
  })
})

describe("InactiveCareerNotice", () => {
  it("en las otras pestañas de una carrera inactiva lleva a «Datos» para reactivarla", () => {
    renderWithProviders(<InactiveCareerNotice career={{ ...career, active: false }} work="curriculum" />)

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Malla de Software")
    expect(document.body.textContent).toContain("La carrera está inactiva")
    expect(screen.getByRole("link", { name: "Ir a «Datos»" }).getAttribute("href")).toBe("/admin/facultades-y-carreras/carreras/sw/datos")
  })
})
