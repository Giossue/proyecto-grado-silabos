import { fireEvent, screen, within } from "@testing-library/react"
import { useState } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client"
import { createOptionEntry, deleteOptionEntry, getOptionBank, updateOptionEntry, type OptionBank } from "@/api/option-bank"
import { OptionBankPanel } from "@/components/domain/academic/OptionBankPanel"
import { toast } from "@/lib/toast"
import { flush, renderWithProviders } from "@/test/render"

vi.mock("@/api/option-bank", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/option-bank")>()),
  getOptionBank: vi.fn(),
  createOptionEntry: vi.fn(),
  updateOptionEntry: vi.fn(),
  deleteOptionEntry: vi.fn(),
}))
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))

const TARGETS = [
  { id: "habilidades", label: "Habilidades blandas", group: "Datos generales" },
  { id: "metodologia", label: "Metodología", group: "Datos generales" },
  { id: "unidades/unidades.semanas.contenidos", label: "Unidades · Contenidos", group: "Planificación" },
]
const BANK: OptionBank = {
  entries: [
    { id: "o1", options: ["Trabajo en equipo", "Liderazgo", "Empatía", "Respeto"], targets: ["habilidades", "unidades/unidades.semanas.contenidos"] },
    { id: "o2", options: ["Aprendizaje basado en problemas"], targets: ["metodologia"] },
  ],
  targets: TARGETS,
}

function Harness({ careerId = null, lockReason = null }: { careerId?: string | null; lockReason?: string | null }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Abrir alta
      </button>
      <OptionBankPanel careerId={careerId} lockReason={lockReason} addOpen={open} onAddOpenChange={setOpen} />
    </>
  )
}

const mount = async (props: { careerId?: string | null; lockReason?: string | null } = {}) => {
  const view = renderWithProviders(<Harness {...props} />)
  await flush()
  return view
}
const press = async (element: Element | null | undefined): Promise<void> => {
  fireEvent.click(element!)
  await flush()
}
const button = (name: string | RegExp, root: HTMLElement = document.body) => within(root).getByRole("button", { name })
const dialog = () => screen.getByRole("dialog")
const openAdd = () => press(screen.getByText("Abrir alta"))
const optionBox = (index: number) => within(dialog()).getByRole("textbox", { name: `Opción ${index}` }) as HTMLTextAreaElement
const typeOption = (index: number, value: string) => fireEvent.change(optionBox(index), { target: { value } })
const optionValues = () => within(dialog()).queryAllByRole("textbox", { name: /^Opción \d+$/ }).map((item) => (item as HTMLTextAreaElement).value)
const fill = async (options: string[]) => {
  for (const [index, option] of options.entries()) {
    if (index > 0) await press(button("Agregar otra opción", dialog()))
    typeOption(index + 1, option)
  }
}
const box = (label: string) => within(dialog()).getByRole("checkbox", { name: label })
const rows = () => [...document.querySelectorAll('[data-slot="table-body"] [data-slot="table-row"]')]

describe("Banco de opciones", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getOptionBank).mockResolvedValue(BANK)
    vi.mocked(createOptionEntry).mockResolvedValue({ message: "Opciones agregadas.", entry: { id: "o3", options: ["Una", "Otra"], targets: ["metodologia"] } })
    vi.mocked(updateOptionEntry).mockResolvedValue({ message: "Opciones guardadas.", entry: { id: "o1", options: ["Trabajo colaborativo", "Liderazgo"], targets: ["habilidades"] } })
    vi.mocked(deleteOptionEntry).mockResolvedValue({ message: "Opciones eliminadas." })
  })

  it("lista cada fila con sus dos primeras opciones, cuántas faltan y los campos donde aparecen", async () => {
    await mount()

    expect(getOptionBank).toHaveBeenCalledWith(null)
    expect([...document.querySelectorAll('[data-slot="table-header"] th')].map((cell) => cell.textContent)).toEqual(["Opciones", "Dónde aparece", "Acciones"])
    expect(rows()).toHaveLength(2)
    const first = rows()[0]!
    expect([...first.querySelectorAll("td:first-child li")].map((item) => item.textContent)).toEqual(["Trabajo en equipo", "Liderazgo"])
    expect(first.querySelector("td")?.textContent).toContain("y 2 más")
    expect(rows()[1]!.querySelector("td")?.textContent).toBe("Aprendizaje basado en problemas")
    expect([...first.querySelectorAll('[data-slot="badge"]')].map((chip) => chip.textContent)).toEqual(["Habilidades blandas", "Unidades · Contenidos"])
    expect(first.textContent).toContain("Datos generales")
    expect(first.textContent).toContain("Planificación")
  })

  it("sin opciones invita a agregar las primeras", async () => {
    vi.mocked(getOptionBank).mockResolvedValue({ entries: [], targets: TARGETS })
    await mount()

    expect(document.body.textContent).toContain("Todavía no hay opciones. Agregue las primeras para que los docentes las peguen en su sílabo")
  })

  it("agrega varias opciones en recuadros apilados con «+» y los campos marcados", async () => {
    await mount()
    await openAdd()

    expect(within(dialog()).getByRole("heading").textContent).toBe("Agregar opciones")
    expect(within(dialog()).queryByLabelText(/Nombre/)).toBeNull()
    expect(optionValues()).toEqual([""])
    expect(within(dialog()).queryByRole("button", { name: /^Quitar opción/ })).toBeNull()
    await fill(["  Una  ", "Otra"])
    expect(document.activeElement).toBe(optionBox(2))
    await press(button("Agregar otra opción", dialog()))
    expect(optionValues()).toEqual(["  Una  ", "Otra", ""])
    await press(box("Metodología"))
    await press(box("Unidades · Contenidos"))
    await press(button("Guardar", dialog()))

    expect(createOptionEntry).toHaveBeenCalledWith({ options: ["Una", "Otra"], targets: ["metodologia", "unidades/unidades.semanas.contenidos"] }, null)
    expect(toast.success).toHaveBeenCalledWith("Opciones agregadas.")
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(rows().map((row) => row.querySelector("td")?.textContent)).toContain("UnaOtra")
  })

  it("muestra el contador de una opción solo cuando es larga", async () => {
    await mount()
    await openAdd()

    typeOption(1, "Corta")
    expect(dialog().textContent).not.toContain("/1000")
    typeOption(1, "x".repeat(850))
    expect(dialog().textContent).toContain("850/1000")
  })

  it("al pegar varios renglones en una opción los separa en opciones", async () => {
    await mount()
    await openAdd()

    fireEvent.paste(optionBox(1), { clipboardData: { getData: () => "Uno\r\n\n  Dos  \nTres" } })
    await flush()
    expect(optionValues()).toEqual(["Uno", "Dos", "Tres"])
    fireEvent.paste(optionBox(2), { clipboardData: { getData: () => "Cuatro\nCinco" } })
    await flush()
    expect(optionValues()).toEqual(["Uno", "Dos", "Cuatro", "Cinco", "Tres"])
  })

  it("quita una opción con su botón", async () => {
    await mount()
    await openAdd()
    await fill(["Una", "Otra"])

    await press(button("Quitar opción 1", dialog()))
    expect(optionValues()).toEqual(["Otra"])
    expect(within(dialog()).queryByRole("button", { name: /^Quitar opción/ })).toBeNull()
  })

  it("«Marcar todo el grupo» marca los campos de esa sección y luego los quita", async () => {
    await mount()
    await openAdd()

    const group = within(dialog()).getByRole("group", { name: "Datos generales" })
    await press(within(group).getByRole("button", { name: "Marcar todo el grupo" }))
    expect([box("Habilidades blandas"), box("Metodología"), box("Unidades · Contenidos")].map((item) => item.getAttribute("aria-checked"))).toEqual(["true", "true", "false"])
    await press(within(group).getByRole("button", { name: "Quitar todo el grupo" }))
    expect(box("Habilidades blandas").getAttribute("aria-checked")).toBe("false")
  })

  it("sin opciones ni campos marca cada error y no llama al servidor", async () => {
    await mount()
    await openAdd()
    typeOption(1, "   ")

    await press(button("Guardar", dialog()))

    expect(dialog().textContent).toContain("Escriba al menos una opción")
    expect(dialog().textContent).toContain("Marque al menos un campo donde aparecen las opciones")
    expect(createOptionEntry).not.toHaveBeenCalled()
  })

  it("muestra junto a los campos el error que devuelve el servidor", async () => {
    vi.mocked(createOptionEntry).mockRejectedValue(new ApiError("Datos inválidos", 422, { targets: ["Uno de los campos marcados ya no está en la plantilla. Vuelva a marcarlos."] }))
    await mount()
    await openAdd()
    await fill(["Una"])
    await press(box("Metodología"))
    await press(button("Guardar", dialog()))

    expect(within(dialog()).getByRole("group", { name: /¿Dónde aparece\?/ }).textContent).toContain("Uno de los campos marcados ya no está en la plantilla")
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("muestra junto a las opciones el error de opciones del servidor", async () => {
    vi.mocked(createOptionEntry).mockRejectedValue(new ApiError("Datos inválidos", 422, { options: ["Escriba hasta 50 opciones."] }))
    await mount()
    await openAdd()
    await fill(["Una"])
    await press(box("Metodología"))
    await press(button("Guardar", dialog()))

    expect(within(dialog()).getByRole("group", { name: "Opciones" }).textContent).toContain("Escriba hasta 50 opciones")
  })

  it("si el proceso se bloqueó mientras tanto muestra el motivo en la ventana", async () => {
    vi.mocked(createOptionEntry).mockRejectedValue(new ApiError("Datos inválidos", 422, { process: ["El proyecto de carrera no se puede editar con el proceso de sílabos finalizado."] }))
    await mount()
    await openAdd()
    await fill(["Una"])
    await press(box("Metodología"))
    await press(button("Guardar", dialog()))

    expect(dialog().textContent).toContain("El proyecto de carrera no se puede editar con el proceso de sílabos finalizado")
  })

  it("edita las opciones en la misma ventana, con sus recuadros y campos", async () => {
    await mount()

    await press(button("Editar Trabajo en equipo"))
    expect(within(dialog()).getByRole("heading").textContent).toBe("Editar opciones")
    expect(optionValues()).toEqual(["Trabajo en equipo", "Liderazgo", "Empatía", "Respeto"])
    expect(box("Habilidades blandas").getAttribute("aria-checked")).toBe("true")
    expect(box("Unidades · Contenidos").getAttribute("aria-checked")).toBe("true")
    typeOption(1, "Trabajo colaborativo")
    await press(button("Quitar opción 4", dialog()))
    await press(button("Quitar opción 3", dialog()))
    await press(box("Unidades · Contenidos"))
    await press(button("Guardar", dialog()))

    expect(updateOptionEntry).toHaveBeenCalledWith("o1", { options: ["Trabajo colaborativo", "Liderazgo"], targets: ["habilidades"] }, null)
    expect(toast.success).toHaveBeenCalledWith("Opciones guardadas.")
    expect(rows()[0]!.querySelector("td")?.textContent).toBe("Trabajo colaborativoLiderazgo")
  })

  it("elimina las opciones después de confirmar, diciendo cuántas son", async () => {
    await mount()

    await press(button("Eliminar Trabajo en equipo"))
    expect(within(dialog()).getByRole("heading").textContent).toBe("¿Eliminar estas opciones?")
    expect(dialog().textContent).toContain("4 opciones")
    expect(deleteOptionEntry).not.toHaveBeenCalled()
    await press(button("Eliminar", dialog()))

    expect(deleteOptionEntry).toHaveBeenCalledWith("o1", null)
    expect(toast.success).toHaveBeenCalledWith("Opciones eliminadas.")
    expect(rows()).toHaveLength(1)
  })

  it("en solo lectura muestra las opciones sin acciones", async () => {
    await mount({ lockReason: "El proyecto de carrera no se puede editar con el proceso de sílabos finalizado." })

    expect(rows()).toHaveLength(2)
    expect(screen.queryByRole("button", { name: /^Editar / })).toBeNull()
    expect(screen.queryByRole("button", { name: /^Eliminar / })).toBeNull()
    expect(screen.queryByText("Acciones")).toBeNull()
  })

  it("Administración trabaja sobre el banco de la carrera indicada", async () => {
    await mount({ careerId: "carrera-9" })
    expect(getOptionBank).toHaveBeenCalledWith("carrera-9")

    await openAdd()
    await fill(["Una"])
    await press(box("Metodología"))
    await press(button("Guardar", dialog()))
    expect(createOptionEntry).toHaveBeenCalledWith({ options: ["Una"], targets: ["metodologia"] }, "carrera-9")

    await press(button("Eliminar Trabajo en equipo"))
    await press(button("Eliminar", dialog()))
    expect(deleteOptionEntry).toHaveBeenCalledWith("o1", "carrera-9")
  })
})
