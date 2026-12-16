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
  { id: "habilidades", label: "Habilidades blandas", group: "2. Datos generales" },
  { id: "metodologia", label: "7.1 Metodología", group: "2. Datos generales" },
  { id: "contenidos", label: "Contenidos temáticos", group: "Planificación" },
]
const BANK: OptionBank = {
  entries: [
    { id: "o1", name: null, options: ["Trabajo en equipo", "Liderazgo", "Empatía", "Respeto"], targets: ["habilidades", "contenidos"] },
    { id: "o2", name: "Metodologías", options: ["Aprendizaje basado en problemas"], targets: ["metodologia"] },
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
const heading = () => within(dialog()).getByRole("heading").textContent
const openAdd = () => press(screen.getByText("Abrir alta"))
const nameBox = () => within(dialog()).getByRole("textbox", { name: "Nombre del grupo" }) as HTMLInputElement
const optionBox = (index: number) => within(dialog()).getByRole("textbox", { name: `Opción ${index}` }) as HTMLTextAreaElement
const optionValues = () => within(dialog()).queryAllByRole("textbox", { name: /^Opción \d+$/ }).map((item) => (item as HTMLTextAreaElement).value)
const write = async (name: string, options: string[]) => {
  fireEvent.change(nameBox(), { target: { value: name } })
  while (optionValues().length > options.length) await press(button(`Quitar opción ${optionValues().length}`, dialog()))
  for (const [index, option] of options.entries()) {
    if (index >= optionValues().length) await press(button("Agregar otra opción", dialog()))
    fireEvent.change(optionBox(index + 1), { target: { value: option } })
  }
}
const box = (label: string) => within(dialog()).getByRole("checkbox", { name: label })
const cards = () => [...document.querySelectorAll("[data-option-entry]")] as HTMLElement[]
const titles = () => cards().map((card) => card.querySelector("h2")?.textContent)
const edit = (name: string) => press(button(`Editar ${name}`))
const search = (value: string) => fireEvent.change(screen.getByRole("searchbox", { name: "Buscar opciones" }), { target: { value } })

describe("Banco de opciones", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getOptionBank).mockResolvedValue(BANK)
    vi.mocked(createOptionEntry).mockResolvedValue({ message: "Opciones agregadas.", entry: { id: "o3", name: "Nuevas", options: ["Una", "Otra"], targets: ["metodologia"] } })
    vi.mocked(updateOptionEntry).mockResolvedValue({ message: "Opciones guardadas.", entry: { id: "o1", name: "Habilidades", options: ["Trabajo colaborativo", "Liderazgo"], targets: ["habilidades"] } })
    vi.mocked(deleteOptionEntry).mockResolvedValue({ message: "Opciones eliminadas." })
  })

  it("muestra cada grupo en una tarjeta solo con su nombre, cuántas opciones tiene y «Editar»", async () => {
    await mount()

    expect(getOptionBank).toHaveBeenCalledWith(null)
    expect(document.querySelector("table")).toBeNull()
    expect(titles()).toEqual(["Trabajo en equipo", "Metodologías"])
    expect(cards().map((card) => card.textContent)).toEqual(["Trabajo en equipo4 opcionesEditar", "Metodologías1 opciónEditar"])
    expect(within(cards()[0]!).getAllByRole("button").map((item) => item.textContent)).toEqual(["Editar"])
  })

  it("busca por nombre del grupo, por opción o por campo", async () => {
    await mount()

    search("metodolog")
    await flush()
    expect(titles()).toEqual(["Metodologías"])
    search("empatía")
    await flush()
    expect(titles()).toEqual(["Trabajo en equipo"])
    search("contenidos")
    await flush()
    expect(titles()).toEqual(["Trabajo en equipo"])
    search("nada parecido")
    await flush()
    expect(document.body.textContent).toContain("Ningún grupo coincide con la búsqueda")
  })

  it("sin grupos invita a crear el primero con su botón", async () => {
    vi.mocked(getOptionBank).mockResolvedValue({ entries: [], targets: TARGETS })
    await mount()

    expect(document.body.textContent).toContain("Todavía no hay grupos de opciones")
    await press(button("Nuevo grupo"))
    expect(heading()).toBe("Nuevo grupo")
  })

  it("crea un grupo en dos pasos: nombre y opciones, y después dónde aparece", async () => {
    await mount()
    await openAdd()

    expect(heading()).toBe("Nuevo grupo")
    expect(dialog().textContent).toContain("Paso 1 de 2")
    expect(within(dialog()).queryByRole("checkbox")).toBeNull()
    expect(optionValues()).toEqual([""])
    await write("  Nuevas  ", ["  Una  ", "", "Otra", "Una"])
    expect(dialog().textContent).toContain("2 opciones")
    await press(button("Siguiente", dialog()))

    expect(dialog().textContent).toContain("Paso 2 de 2")
    expect(createOptionEntry).not.toHaveBeenCalled()
    await press(box("7.1 Metodología"))
    await press(box("Contenidos temáticos"))
    expect(dialog().textContent).toContain("2 campos marcados")
    await press(button("Guardar", dialog()))

    expect(createOptionEntry).toHaveBeenCalledWith({ name: "Nuevas", options: ["Una", "Otra"], targets: ["metodologia", "contenidos"] }, null)
    expect(toast.success).toHaveBeenCalledWith("Opciones agregadas.")
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(titles()).toEqual(["Trabajo en equipo", "Metodologías", "Nuevas"])
  })

  it("«Atrás» vuelve al paso 1 sin perder lo escrito ni lo marcado", async () => {
    await mount()
    await openAdd()
    await write("Nuevas", ["Una"])
    await press(button("Siguiente", dialog()))
    await press(box("7.1 Metodología"))

    await press(button("Atrás", dialog()))
    expect(nameBox().value).toBe("Nuevas")
    expect(optionValues()).toEqual(["Una"])
    await press(button("Siguiente", dialog()))
    expect(box("7.1 Metodología").getAttribute("aria-checked")).toBe("true")
  })

  it("no pasa al paso 2 sin nombre ni opciones", async () => {
    await mount()
    await openAdd()
    fireEvent.change(optionBox(1), { target: { value: "   " } })

    await press(button("Siguiente", dialog()))

    expect(dialog().textContent).toContain("Escriba el nombre del grupo")
    expect(dialog().textContent).toContain("Escriba al menos una opción")
    expect(dialog().textContent).toContain("Paso 1 de 2")
    expect(document.activeElement).toBe(nameBox())
  })

  it("no deja un nombre de más de 120 caracteres", async () => {
    await mount()
    await openAdd()
    await write("x".repeat(121), ["Una"])

    await press(button("Siguiente", dialog()))

    expect(dialog().textContent).toContain("El nombre admite hasta 120 caracteres")
  })

  it("«Todos» marca los campos de esa sección y luego los quita", async () => {
    await mount()
    await edit("Metodologías")
    await press(button("Siguiente", dialog()))

    const group = within(dialog()).getByRole("group", { name: "2. Datos generales" })
    const all = within(group).getByRole("checkbox", { name: "Todos" })
    expect(all.getAttribute("aria-checked")).toBe("mixed")
    await press(all)
    expect([box("Habilidades blandas"), box("7.1 Metodología"), box("Contenidos temáticos")].map((item) => item.getAttribute("aria-checked"))).toEqual(["true", "true", "false"])
    await press(all)
    expect([box("Habilidades blandas"), box("7.1 Metodología")].map((item) => item.getAttribute("aria-checked"))).toEqual(["false", "false"])
  })

  it("una sección con un solo campo del mismo nombre va en una línea", async () => {
    vi.mocked(getOptionBank).mockResolvedValue({
      entries: [{ id: "o9", name: "Sueltas", options: ["Una"], targets: [] }],
      targets: [
        { id: "descripcion", label: "Descripción de la asignatura", group: "2. Descripción de la asignatura" },
        { id: "objetivo", label: "Objetivo General", group: "3. Objetivos de la asignatura" },
      ],
    })
    await mount()
    await edit("Sueltas")
    await press(button("Siguiente", dialog()))

    expect(within(dialog()).queryByRole("group", { name: "2. Descripción de la asignatura" })).toBeNull()
    expect(within(dialog()).getByRole("group", { name: "3. Objetivos de la asignatura" }).textContent).toContain("Objetivo General")
    expect(dialog().textContent).toContain("Ningún campo marcado")
    await press(box("2. Descripción de la asignatura"))
    expect(dialog().textContent).toContain("1 campo marcado")
  })

  it("«Editar» abre los dos pasos con el nombre, una casilla por opción y los campos marcados", async () => {
    await mount()

    await edit("Metodologías")
    expect(heading()).toBe("Editar grupo")
    expect(dialog().textContent).toContain("Paso 1 de 2")
    expect(nameBox().value).toBe("Metodologías")
    expect(optionValues()).toEqual(["Aprendizaje basado en problemas"])
    await write("Métodos", ["Aprendizaje basado en problemas", "Estudio de casos"])
    await press(button("Siguiente", dialog()))
    expect(box("7.1 Metodología").getAttribute("aria-checked")).toBe("true")
    await press(box("Contenidos temáticos"))
    await press(button("Guardar", dialog()))

    expect(updateOptionEntry).toHaveBeenCalledWith("o2", { name: "Métodos", options: ["Aprendizaje basado en problemas", "Estudio de casos"], targets: ["metodologia", "contenidos"] }, null)
    expect(toast.success).toHaveBeenCalledWith("Opciones guardadas.")
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("Enter en una opción agrega otra casilla debajo y la enfoca; la «X» la quita", async () => {
    await mount()
    await openAdd()
    fireEvent.change(optionBox(1), { target: { value: "Una" } })

    fireEvent.keyDown(optionBox(1), { key: "Enter" })
    await flush()
    expect(optionValues()).toEqual(["Una", ""])
    expect(document.activeElement).toBe(optionBox(2))
    fireEvent.change(optionBox(2), { target: { value: "Tres" } })
    fireEvent.keyDown(optionBox(1), { key: "Enter" })
    await flush()
    expect(optionValues()).toEqual(["Una", "", "Tres"])
    expect(document.activeElement).toBe(optionBox(2))

    await press(button("Quitar opción 2", dialog()))
    expect(optionValues()).toEqual(["Una", "Tres"])
    await press(button("Quitar opción 1", dialog()))
    expect(optionValues()).toEqual(["Tres"])
    expect(within(dialog()).queryByRole("button", { name: /^Quitar opción/ })).toBeNull()
  })

  it("Shift+Enter no agrega casilla", async () => {
    await mount()
    await openAdd()

    fireEvent.keyDown(optionBox(1), { key: "Enter", shiftKey: true })
    await flush()
    expect(optionValues()).toEqual([""])
  })

  it("al pegar varios renglones en una opción los separa en casillas", async () => {
    await mount()
    await openAdd()

    fireEvent.paste(optionBox(1), { clipboardData: { getData: () => "Uno\r\n\n  Dos  \nTres" } })
    await flush()
    expect(optionValues()).toEqual(["Uno", "Dos", "Tres"])
    expect(dialog().textContent).toContain("3 opciones")
  })

  it("muestra el contador de una opción solo cuando es larga", async () => {
    await mount()
    await openAdd()

    fireEvent.change(optionBox(1), { target: { value: "Corta" } })
    expect(dialog().textContent).not.toContain("/1000")
    fireEvent.change(optionBox(1), { target: { value: "x".repeat(850) } })
    expect(dialog().textContent).toContain("850/1000")
  })

  it("a un grupo viejo sin nombre le pide el nombre antes de seguir", async () => {
    await mount()

    await edit("Trabajo en equipo")
    expect(nameBox().value).toBe("")
    await press(button("Siguiente", dialog()))
    expect(dialog().textContent).toContain("Escriba el nombre del grupo")
    fireEvent.change(nameBox(), { target: { value: "Habilidades" } })
    await press(button("Siguiente", dialog()))
    expect(box("Habilidades blandas").getAttribute("aria-checked")).toBe("true")
    await press(button("Guardar", dialog()))

    expect(updateOptionEntry).toHaveBeenCalledWith("o1", { name: "Habilidades", options: ["Trabajo en equipo", "Liderazgo", "Empatía", "Respeto"], targets: ["habilidades", "contenidos"] }, null)
    expect(titles()[0]).toBe("Habilidades")
  })

  it("muestra junto a los campos el error que devuelve el servidor", async () => {
    vi.mocked(createOptionEntry).mockRejectedValue(new ApiError("Datos inválidos", 422, { targets: ["Uno de los campos marcados ya no está en la plantilla. Vuelva a marcarlos."] }))
    await mount()
    await openAdd()
    await write("Nuevas", ["Una"])
    await press(button("Siguiente", dialog()))
    await press(box("7.1 Metodología"))
    await press(button("Guardar", dialog()))

    expect(within(dialog()).getByRole("group", { name: /¿Dónde aparece\?/ }).textContent).toContain("Uno de los campos marcados ya no está en la plantilla")
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("si el proceso se bloqueó mientras tanto muestra el motivo en la ventana", async () => {
    vi.mocked(createOptionEntry).mockRejectedValue(new ApiError("Datos inválidos", 422, { process: ["El proyecto de carrera no se puede editar con el proceso de sílabos finalizado."] }))
    await mount()
    await openAdd()
    await write("Nuevas", ["Una"])
    await press(button("Siguiente", dialog()))
    await press(button("Guardar", dialog()))

    expect(dialog().textContent).toContain("El proyecto de carrera no se puede editar con el proceso de sílabos finalizado")
  })

  it("«Eliminar grupo» está en la ventana de edición, no al crear, y borra después de confirmar", async () => {
    await mount()
    await openAdd()
    expect(within(dialog()).queryByRole("button", { name: "Eliminar grupo" })).toBeNull()
    await press(button("Cancelar", dialog()))

    await edit("Trabajo en equipo")
    await press(button("Eliminar grupo", dialog()))
    expect(heading()).toBe("¿Eliminar este grupo?")
    expect(dialog().textContent).toContain("4 opciones")
    expect(deleteOptionEntry).not.toHaveBeenCalled()
    await press(button("Eliminar", dialog()))

    expect(deleteOptionEntry).toHaveBeenCalledWith("o1", null)
    expect(toast.success).toHaveBeenCalledWith("Opciones eliminadas.")
    expect(cards()).toHaveLength(1)
  })

  it("en solo lectura muestra las tarjetas sin «Editar»", async () => {
    await mount({ lockReason: "El proyecto de carrera no se puede editar con el proceso de sílabos finalizado." })

    expect(cards()).toHaveLength(2)
    expect(screen.queryByRole("button", { name: /^Editar / })).toBeNull()
  })

  it("Administración trabaja sobre el banco de la carrera indicada", async () => {
    await mount({ careerId: "carrera-9" })
    expect(getOptionBank).toHaveBeenCalledWith("carrera-9")

    await openAdd()
    await write("Nuevas", ["Una"])
    await press(button("Siguiente", dialog()))
    await press(box("7.1 Metodología"))
    await press(button("Guardar", dialog()))
    expect(createOptionEntry).toHaveBeenCalledWith({ name: "Nuevas", options: ["Una"], targets: ["metodologia"] }, "carrera-9")

    await edit("Trabajo en equipo")
    await press(button("Eliminar grupo", dialog()))
    await press(button("Eliminar", dialog()))
    expect(deleteOptionEntry).toHaveBeenCalledWith("o1", "carrera-9")
  })
})
