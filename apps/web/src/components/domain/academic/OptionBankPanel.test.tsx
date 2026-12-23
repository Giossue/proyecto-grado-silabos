import { cleanup, fireEvent, screen, within } from "@testing-library/react"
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
const SUBJECTS = [
  { id: "s1", code: "SW-B1-002", name: "Álgebra Lineal", cycle: 1, malla: "SW-2024" },
  { id: "s2", code: "SW-B1-003", name: "Cálculo I", cycle: 1, malla: "SW-2024" },
  { id: "s8", code: "SW-P8-001", name: "Calidad de Software", cycle: 8, malla: "SW-2024" },
]
const BANK: OptionBank = {
  entries: [
    { id: "o1", name: null, options: ["Trabajo en equipo", "Liderazgo", "Empatía", "Respeto"], targets: ["habilidades", "contenidos"], cycles: [], subjects: [] },
    { id: "o2", name: "Metodologías", options: ["Aprendizaje basado en problemas"], targets: ["metodologia"], cycles: [1], subjects: ["s8"] },
  ],
  targets: TARGETS,
  subjects: SUBJECTS,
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
const PANEL_NAME = /^(Nuevo|Editar) grupo$/
const panel = () => screen.getByRole("dialog", { name: PANEL_NAME })
const panelOpen = () => screen.queryByRole("dialog", { name: PANEL_NAME }) !== null
const heading = () => within(panel()).getByRole("heading").textContent
const openAdd = () => press(screen.getByText("Abrir alta"))
const nameBox = () => within(panel()).getByRole("textbox", { name: /^Nombre del grupo/ }) as HTMLInputElement
const draft = () => within(panel()).getByRole("textbox", { name: "Nueva opción" }) as HTMLTextAreaElement
const chips = () => within(panel()).queryAllByRole("button", { name: /^Editar opción \d+/ }).map((item) => item.textContent)
const type = async (text: string) => {
  fireEvent.change(draft(), { target: { value: text } })
  fireEvent.keyDown(draft(), { key: "Enter" })
  await flush()
}
const write = async (name: string, options: string[]) => {
  fireEvent.change(nameBox(), { target: { value: name } })
  for (const option of options) await type(option)
}
const pill = (name: string, root: HTMLElement = panel()) => within(root).getByRole("checkbox", { name })
const pressed = (name: string, root: HTMLElement = panel()) => pill(name, root).getAttribute("aria-checked")
const group = (name: string) => within(panel()).getByRole("group", { name })
const expand = (cycle: number) => press(within(panel()).getByRole("button", { name: new RegExp(`^Ciclo ${cycle}(?!\\d)`) }))
const cards = () => [...document.querySelectorAll("[data-option-entry]")] as HTMLElement[]
const titles = () => cards().map((card) => card.querySelector("h2")?.textContent)
const edit = (name: string) => press(button(`Editar ${name}`))
const toStep = async (steps: number): Promise<void> => {
  for (let index = 0; index < steps; index += 1) await press(button("Siguiente", panel()))
}
const walk = async (): Promise<void> => {
  for (let index = 0; index < 3 && within(panel()).queryByRole("button", { name: "Siguiente" }); index += 1) await press(button("Siguiente", panel()))
}
const create = async (): Promise<void> => {
  await walk()
  const last = within(panel()).queryByRole("button", { name: "Crear grupo" })
  if (last) await press(last)
}
const save = async (): Promise<void> => {
  await walk()
  const last = within(panel()).queryByRole("button", { name: "Guardar" })
  if (last) await press(last)
}
const search = (value: string) => fireEvent.change(screen.getByRole("searchbox", { name: "Buscar opciones" }), { target: { value } })

describe("Banco de opciones", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getOptionBank).mockResolvedValue(BANK)
    vi.mocked(createOptionEntry).mockResolvedValue({ message: "Opciones agregadas.", entry: { id: "o3", name: "Nuevas", options: ["Una", "Otra"], targets: ["metodologia"], cycles: [], subjects: [] } })
    vi.mocked(updateOptionEntry).mockResolvedValue({ message: "Opciones guardadas.", entry: { id: "o1", name: "Habilidades", options: ["Trabajo colaborativo", "Liderazgo"], targets: ["habilidades"], cycles: [], subjects: [] } })
    vi.mocked(deleteOptionEntry).mockResolvedValue({ message: "Opciones eliminadas." })
  })

  it("muestra cada grupo en una tarjeta con su nombre, cuántas opciones tiene y, debajo, sus ciclos y sus materias, con un lápiz sin texto para editar", async () => {
    await mount()

    expect(getOptionBank).toHaveBeenCalledWith(null)
    expect(document.querySelector("table")).toBeNull()
    expect(titles()).toEqual(["Trabajo en equipo", "Metodologías"])
    expect(cards().map((card) => card.textContent)).toEqual(["Trabajo en equipo4 opcionesTodas las materias", "Metodologías1 opción1 ciclo(s)1 materia(s)"])
    const pencil = within(cards()[0]!).getByRole("button", { name: "Editar Trabajo en equipo" })
    expect(pencil.textContent).toBe("")
    expect(pencil.querySelector("svg")).not.toBeNull()
    expect(panelOpen()).toBe(false)
  })

  it("la tarjeta entera abre el grupo y lleva su flecha; con el banco bloqueado no se abre ni la lleva", async () => {
    await mount()
    expect(cards().every((card) => card.querySelector("[data-card-arrow]") !== null)).toBe(true)
    await press(cards()[0]!)
    expect(heading()).toBe("Editar grupo")
    cleanup()

    await mount({ lockReason: "Bloqueado" })
    expect(document.querySelector("[data-card-arrow]")).toBeNull()
    await press(cards()[0]!)
    expect(panelOpen()).toBe(false)
  })

  it("sin pérdidas no muestra aviso ni marcas", async () => {
    await mount()

    expect(document.querySelector("[data-lost-notice]")).toBeNull()
    expect(document.querySelector("[data-lost]")).toBeNull()
  })

  it("avisa arriba y marca cada grupo que perdió campos o materias; al editar el que perdió todas sus materias lo dice y lo deja para todas", async () => {
    vi.mocked(getOptionBank).mockResolvedValue({
      ...BANK,
      entries: [
        { ...BANK.entries[0]!, lost_targets: 2 },
        { id: "o5", name: "Herramientas", options: ["Copilot"], targets: ["metodologia"], cycles: [], subjects: [], lost_targets: 0, lost_subjects: 1 },
        { ...BANK.entries[1]!, lost_targets: 0, lost_subjects: 0 },
      ],
    })
    await mount()

    expect(document.querySelector("[data-lost-notice]")?.textContent).toBe("La plantilla o la malla cambió: 2 grupos perdieron campos o materias. Revíselos con «Editar».")
    expect(cards().map((card) => card.querySelector("[data-lost]")?.textContent ?? null)).toEqual(["Perdió 2 campos", "Perdió 1 materia", null])
    expect(cards()[1]!.textContent).toContain("Ninguna materia")

    await edit("Herramientas")
    await toStep(2)
    expect(panel().textContent).toContain("Las materias de este grupo ya no están en la malla")
    expect(pressed("Todas las materias")).toBe("true")
    await save()
    expect(updateOptionEntry).toHaveBeenCalledWith("o5", { name: "Herramientas", options: ["Copilot"], targets: ["metodologia"], cycles: [], subjects: [] }, null)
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
    vi.mocked(getOptionBank).mockResolvedValue({ entries: [], targets: TARGETS, subjects: SUBJECTS })
    await mount()

    expect(document.body.textContent).toContain("Todavía no hay grupos de opciones")
    await press(button("Nuevo grupo"))
    expect(panelOpen()).toBe(true)
    expect(heading()).toBe("Nuevo grupo")
  })

  it("crea un grupo en una ventana de tres pasos: contenido, dónde aparece y para qué materias", async () => {
    await mount()
    await openAdd()

    expect(document.querySelector('[data-slot="dialog-overlay"]')).not.toBeNull()
    const steps = within(within(panel()).getByRole("navigation", { name: "Pasos del grupo" })).getAllByRole("listitem")
    expect(steps.map((item) => item.textContent)).toEqual(["1Contenido (actual)", "2Campos", "3Materias"])
    expect(within(panel()).queryByRole("group", { name: "Campos donde aparece" })).toBeNull()
    expect(within(panel()).queryByRole("button", { name: "Atrás" })).toBeNull()
    expect(heading()).toBe("Nuevo grupo")
    expect(document.activeElement).toBe(nameBox())
    expect(chips()).toEqual([])
    expect(panel().textContent).not.toContain("Ninguna opción todavía")
    await write("  Nuevas  ", ["  Una  ", "", "Otra", "Una"])
    expect(chips()).toEqual(["Una", "Otra"])
    expect(panel().textContent).not.toContain("2 opciones")
    await toStep(1)
    expect(within(panel()).getByRole("group", { name: "Campos donde aparece" })).not.toBeNull()
    await press(pill("7.1 Metodología"))
    await press(pill("Contenidos temáticos"))
    await toStep(1)
    expect(pressed("Todas las materias")).toBe("true")
    expect(within(panel()).queryByRole("button", { name: "Siguiente" })).toBeNull()
    await press(button("Atrás", panel()))
    expect(pressed("7.1 Metodología")).toBe("true")
    await create()

    expect(createOptionEntry).toHaveBeenCalledWith({ name: "Nuevas", options: ["Una", "Otra"], targets: ["metodologia", "contenidos"], cycles: [], subjects: [] }, null)
    expect(toast.success).toHaveBeenCalledWith("Opciones agregadas.")
    expect(panelOpen()).toBe(false)
    expect(titles()).toEqual(["Trabajo en equipo", "Metodologías", "Nuevas"])
  })

  it("lo que quedó escrito sin Enter se guarda como una opción más", async () => {
    await mount()
    await openAdd()
    await write("Nuevas", ["Una"])
    fireEvent.change(draft(), { target: { value: "Otra" } })

    await create()

    expect(createOptionEntry).toHaveBeenCalledWith(expect.objectContaining({ options: ["Una", "Otra"] }), null)
  })

  it("no guarda sin nombre ni opciones y vuelve al nombre", async () => {
    await mount()
    await openAdd()
    fireEvent.change(draft(), { target: { value: "   " } })

    await create()

    expect(panel().textContent).toContain("Escriba el nombre del grupo")
    expect(panel().textContent).toContain("Escriba al menos una opción")
    expect(createOptionEntry).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(nameBox())
  })

  it("marca con asterisco el nombre y las opciones, y quita cada aviso en cuanto se corrige", async () => {
    await mount()
    await openAdd()

    expect(within(panel()).getByText("Nombre del grupo").parentElement!.textContent).toContain("*")
    expect(nameBox().getAttribute("aria-required")).toBe("true")
    expect(within(panel()).getByText("Opciones").textContent).toContain("*")
    await create()
    expect(panel().textContent).toContain("Escriba el nombre del grupo")
    expect(panel().textContent).toContain("Escriba al menos una opción")
    fireEvent.change(nameBox(), { target: { value: "Habilidades" } })
    await flush()
    expect(panel().textContent).not.toContain("Escriba el nombre del grupo")
    await type("Liderazgo")
    expect(panel().textContent).not.toContain("Escriba al menos una opción")
  })

  it("no deja un nombre de más de 120 caracteres", async () => {
    await mount()
    await openAdd()
    await write("x".repeat(121), ["Una"])

    await create()

    expect(panel().textContent).toContain("El nombre admite hasta 120 caracteres")
  })

  it("la casilla «Todos» marca los campos de esa sección y al desmarcarla los quita", async () => {
    await mount()
    await edit("Metodologías")
    await toStep(1)

    const section = group("2. Datos generales")
    expect([pressed("Habilidades blandas", section), pressed("7.1 Metodología", section)]).toEqual(["false", "true"])
    expect(pressed("Todos", section)).toBe("mixed")
    await press(pill("Todos", section))
    expect([pressed("Habilidades blandas", section), pressed("7.1 Metodología", section), pressed("Contenidos temáticos")]).toEqual(["true", "true", "false"])
    expect(pressed("Todos", section)).toBe("true")
    await press(pill("Todos", section))
    expect([pressed("Habilidades blandas", section), pressed("7.1 Metodología", section)]).toEqual(["false", "false"])
  })

  it("una sección con un solo campo del mismo nombre muestra una sola casilla con el nombre de la sección", async () => {
    vi.mocked(getOptionBank).mockResolvedValue({
      entries: [{ id: "o9", name: "Sueltas", options: ["Una"], targets: [], cycles: [], subjects: [] }],
      subjects: [],
      targets: [
        { id: "descripcion", label: "Descripción de la asignatura", group: "2. Descripción de la asignatura" },
        { id: "objetivo", label: "Objetivo General", group: "3. Objetivos de la asignatura" },
      ],
    })
    await mount()
    await edit("Sueltas")
    await toStep(1)

    expect(within(group("2. Descripción de la asignatura")).getAllByRole("checkbox").map((item) => item.getAttribute("aria-checked"))).toEqual(["false"])
    expect(within(group("2. Descripción de la asignatura")).getByText("2. Descripción de la asignatura")).not.toBeNull()
    expect(within(group("3. Objetivos de la asignatura")).getAllByRole("checkbox", { name: "Objetivo General" })).toHaveLength(1)
    await press(pill("2. Descripción de la asignatura"))
    await toStep(1)
    expect(panel().textContent).toContain("La carrera aún no tiene materias en una malla vigente")
    await save()
    expect(updateOptionEntry).toHaveBeenCalledWith("o9", { name: "Sueltas", options: ["Una"], targets: ["descripcion"], cycles: [], subjects: [] }, null)
  })

  it("«Editar» abre el panel con el nombre, las opciones, los campos y las materias del grupo", async () => {
    await mount()

    await edit("Metodologías")
    expect(heading()).toBe("Editar grupo")
    expect(nameBox().value).toBe("Metodologías")
    expect(chips()).toEqual(["Aprendizaje basado en problemas"])
    fireEvent.change(nameBox(), { target: { value: "Métodos" } })
    await type("Estudio de casos")
    await toStep(1)
    expect(pressed("7.1 Metodología")).toBe("true")
    await press(pill("Contenidos temáticos"))
    await toStep(1)
    await expand(1)
    await expand(8)
    expect([pressed("Todas las materias"), pressed("Álgebra Lineal"), pressed("Calidad de Software")]).toEqual(["true", "true", "true"])
    await save()

    expect(updateOptionEntry).toHaveBeenCalledWith("o2", { name: "Métodos", options: ["Aprendizaje basado en problemas", "Estudio de casos"], targets: ["metodologia", "contenidos"], cycles: [1], subjects: ["s8"] }, null)
    expect(toast.success).toHaveBeenCalledWith("Opciones guardadas.")
    expect(panelOpen()).toBe(false)
  })

  it("una opción se cambia al pulsarla: Enter la guarda, Escape la deja igual y vacía se quita; la «X» también la quita", async () => {
    await mount()
    await openAdd()
    await write("Nuevas", ["Una", "Dos", "Tres"])

    await press(button(/^Editar opción 2/, panel()))
    const box = within(panel()).getByRole("textbox", { name: "Editar opción 2" })
    fireEvent.change(box, { target: { value: "Segunda" } })
    fireEvent.keyDown(box, { key: "Enter" })
    await flush()
    expect(chips()).toEqual(["Una", "Segunda", "Tres"])

    await press(button(/^Editar opción 1/, panel()))
    fireEvent.change(within(panel()).getByRole("textbox", { name: "Editar opción 1" }), { target: { value: "Otra cosa" } })
    fireEvent.keyDown(within(panel()).getByRole("textbox", { name: "Editar opción 1" }), { key: "Escape" })
    await flush()
    expect(chips()).toEqual(["Una", "Segunda", "Tres"])
    expect(panelOpen()).toBe(true)

    await press(button(/^Editar opción 3/, panel()))
    fireEvent.change(within(panel()).getByRole("textbox", { name: "Editar opción 3" }), { target: { value: "  " } })
    fireEvent.keyDown(within(panel()).getByRole("textbox", { name: "Editar opción 3" }), { key: "Enter" })
    await flush()
    expect(chips()).toEqual(["Una", "Segunda"])

    await press(button("Quitar opción 1", panel()))
    expect(chips()).toEqual(["Segunda"])
  })

  it("Shift+Enter no agrega la opción", async () => {
    await mount()
    await openAdd()
    fireEvent.change(draft(), { target: { value: "Una" } })

    fireEvent.keyDown(draft(), { key: "Enter", shiftKey: true })
    await flush()

    expect(chips()).toEqual([])
    expect(draft().value).toBe("Una")
  })

  it("al pegar varios renglones cada uno queda como una opción", async () => {
    await mount()
    await openAdd()

    fireEvent.paste(draft(), { clipboardData: { getData: () => "Uno\r\n\n  Dos  \nTres" } })
    await flush()

    expect(chips()).toEqual(["Uno", "Dos", "Tres"])
  })

  it("muestra el contador solo cuando la opción que escribe es larga", async () => {
    await mount()
    await openAdd()

    fireEvent.change(draft(), { target: { value: "Corta" } })
    expect(panel().textContent).not.toContain("/1000")
    fireEvent.change(draft(), { target: { value: "x".repeat(850) } })
    expect(panel().textContent).toContain("850/1000")
  })

  it("las materias salen por ciclo, cada ciclo contraído, y quitar una deja marcadas las demás de su ciclo", async () => {
    await mount()
    await openAdd()
    await write("Nuevas", ["Una"])
    await toStep(2)

    const toggles = within(panel()).getAllByRole("button", { name: /^Ciclo \d/ })
    expect(toggles.map((item) => item.getAttribute("aria-expanded"))).toEqual(["false", "false"])
    expect(toggles.map((item) => item.textContent)).toEqual(["Ciclo 1 (2 de 2)", "Ciclo 8 (1 de 1)"])
    expect(within(panel()).queryByRole("checkbox", { name: "Álgebra Lineal" })).toBeNull()
    await expand(1)
    await expand(8)
    expect(within(panel()).getAllByRole("button", { name: /^Ciclo \d/ }).map((item) => item.getAttribute("aria-expanded"))).toEqual(["true", "true"])
    expect([pressed("Todas las materias"), pressed("Álgebra Lineal"), pressed("Cálculo I"), pressed("Calidad de Software")]).toEqual(["true", "true", "true", "true"])
    await press(pill("Álgebra Lineal"))
    expect([pressed("Todas las materias"), pressed("Álgebra Lineal"), pressed("Cálculo I"), pressed("Calidad de Software")]).toEqual(["mixed", "false", "true", "true"])
    expect(pressed("Todas", group("Ciclo 1"))).toBe("mixed")
    await create()

    expect(createOptionEntry).toHaveBeenCalledWith({ name: "Nuevas", options: ["Una"], targets: [], cycles: [8], subjects: ["s2"] }, null)
  })

  it("marcar todas las materias de un ciclo lo deja como ciclo entero, y «Todas las materias» marca y quita todo", async () => {
    await mount()
    await edit("Metodologías")
    await toStep(2)
    await expand(1)
    await expand(8)

    expect([pressed("Todas", group("Ciclo 1")), pressed("Álgebra Lineal"), pressed("Calidad de Software")]).toEqual(["true", "true", "true"])
    await press(pill("Todas", group("Ciclo 1")))
    expect([pressed("Todas", group("Ciclo 1")), pressed("Álgebra Lineal"), pressed("Cálculo I")]).toEqual(["false", "false", "false"])
    await press(pill("Álgebra Lineal"))
    expect(pressed("Todas", group("Ciclo 1"))).toBe("mixed")
    await press(pill("Cálculo I"))
    expect(pressed("Todas", group("Ciclo 1"))).toBe("true")
    await press(pill("Todas las materias"))
    expect([pressed("Todas las materias"), pressed("Álgebra Lineal"), pressed("Calidad de Software")]).toEqual(["false", "false", "false"])
    await press(pill("Todas las materias"))
    expect([pressed("Todas las materias"), pressed("Álgebra Lineal"), pressed("Calidad de Software")]).toEqual(["true", "true", "true"])
    await save()

    expect(updateOptionEntry).toHaveBeenCalledWith("o2", { name: "Metodologías", options: ["Aprendizaje basado en problemas"], targets: ["metodologia"], cycles: [], subjects: [] }, null)
  })

  it("un grupo con ciclos y materias sueltas se guarda tal cual", async () => {
    await mount()
    await edit("Metodologías")
    await toStep(2)
    await save()

    expect(updateOptionEntry).toHaveBeenCalledWith("o2", { name: "Metodologías", options: ["Aprendizaje basado en problemas"], targets: ["metodologia"], cycles: [1], subjects: ["s8"] }, null)
  })

  it("no deja guardar sin ninguna materia y lo dice", async () => {
    await mount()
    await openAdd()
    await write("Nuevas", ["Una"])
    await toStep(2)
    await press(pill("Todas las materias"))
    await create()

    expect(createOptionEntry).not.toHaveBeenCalled()
    expect(panel().textContent).toContain("Elija al menos un ciclo o una materia")
    await expand(1)
    await press(pill("Álgebra Lineal"))
    expect(panel().textContent).not.toContain("Elija al menos un ciclo o una materia")
  })

  it("muestra junto al nombre el error que devuelve el servidor", async () => {
    vi.mocked(createOptionEntry).mockRejectedValue(new ApiError("Datos inválidos", 422, { name: ["Escriba el nombre del grupo."] }))
    await mount()
    await openAdd()
    await write("Nuevas", ["Una"])

    await create()

    expect(panel().textContent).toContain("Escriba el nombre del grupo")
    expect(panelOpen()).toBe(true)
  })

  it("muestra junto a los campos el error que devuelve el servidor", async () => {
    vi.mocked(createOptionEntry).mockRejectedValue(new ApiError("Datos inválidos", 422, { targets: ["Uno de los campos marcados ya no está en la plantilla. Vuelva a marcarlos."] }))
    await mount()
    await openAdd()
    await write("Nuevas", ["Una"])
    await toStep(1)
    await press(pill("7.1 Metodología"))

    await create()

    expect(within(panel()).getByRole("group", { name: /Campos donde aparece/ }).textContent).toContain("Uno de los campos marcados ya no está en la plantilla")
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("si el proceso se bloqueó mientras tanto muestra el motivo en el panel", async () => {
    vi.mocked(createOptionEntry).mockRejectedValue(new ApiError("Datos inválidos", 422, { process: ["El proyecto de carrera no se puede editar con el proceso de sílabos finalizado."] }))
    await mount()
    await openAdd()
    await write("Nuevas", ["Una"])

    await create()

    expect(panel().textContent).toContain("El proyecto de carrera no se puede editar con el proceso de sílabos finalizado")
  })

  it("«Eliminar grupo» está al editar, no al crear, y borra después de confirmar", async () => {
    await mount()
    await openAdd()
    expect(within(panel()).queryByRole("button", { name: "Eliminar grupo" })).toBeNull()
    await press(button("Cancelar", panel()))
    expect(panelOpen()).toBe(false)

    await edit("Trabajo en equipo")
    await press(button("Eliminar grupo", panel()))
    const confirm = screen.getByRole("dialog")
    expect(within(confirm).getByRole("heading").textContent).toBe("¿Eliminar este grupo?")
    expect(confirm.textContent).toContain("4 opciones")
    expect(deleteOptionEntry).not.toHaveBeenCalled()
    await press(button("Eliminar", confirm))

    expect(deleteOptionEntry).toHaveBeenCalledWith("o1", null)
    expect(toast.success).toHaveBeenCalledWith("Opciones eliminadas.")
    expect(cards()).toHaveLength(1)
  })

  it("a un grupo viejo sin nombre le pide el nombre antes de guardar", async () => {
    await mount()

    await edit("Trabajo en equipo")
    expect(nameBox().value).toBe("")
    await save()
    expect(panel().textContent).toContain("Escriba el nombre del grupo")
    fireEvent.change(nameBox(), { target: { value: "Habilidades" } })
    await save()

    expect(updateOptionEntry).toHaveBeenCalledWith("o1", { name: "Habilidades", options: ["Trabajo en equipo", "Liderazgo", "Empatía", "Respeto"], targets: ["habilidades", "contenidos"], cycles: [], subjects: [] }, null)
    expect(titles()[0]).toBe("Habilidades")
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
    await toStep(1)
    await press(pill("7.1 Metodología"))
    await create()
    expect(createOptionEntry).toHaveBeenCalledWith({ name: "Nuevas", options: ["Una"], targets: ["metodologia"], cycles: [], subjects: [] }, "carrera-9")

    await edit("Trabajo en equipo")
    await press(button("Eliminar grupo", panel()))
    await press(button("Eliminar", screen.getByRole("dialog")))
    expect(deleteOptionEntry).toHaveBeenCalledWith("o1", "carrera-9")
  })
})
