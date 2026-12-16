import { fireEvent, screen, within } from "@testing-library/react"
import { useState } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client"
import { createOptionEntry, getOptionBankProposal, requestOptionBankProposal, type OptionBankProposal } from "@/api/option-bank"
import { getCoordinationSupportDocuments } from "@/api/support-documents"
import { OptionBankProposalDialog } from "@/components/domain/academic/OptionBankProposalDialog"
import { toast } from "@/lib/toast"
import { flush, renderWithProviders } from "@/test/render"

vi.mock("@/api/option-bank", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/option-bank")>()),
  requestOptionBankProposal: vi.fn(),
  getOptionBankProposal: vi.fn(),
  createOptionEntry: vi.fn(),
}))
vi.mock("@/api/support-documents", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/support-documents")>()),
  getCoordinationSupportDocuments: vi.fn(),
}))
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))

const TARGETS = [
  { id: "habilidades", label: "Habilidades blandas", group: "5. Habilidades blandas" },
  { id: "metodologia", label: "7.1 Metodología", group: "7. Metodología" },
]
const SUBJECTS = [{ id: "s1", code: "SW-B1-002", name: "Álgebra Lineal", cycle: 1, malla: "SW-2024" }]
const DOCUMENTS = [
  { id: "d1", title: "Proyecto de carrera", size: 10, view: "lista", uploaded_at: "2026-12-01T00:00:00Z", ai_readable: true },
  { id: "d2", title: "Perfil de egreso", size: 10, view: "lista", uploaded_at: "2026-12-01T00:00:00Z", ai_readable: false },
] as const
const READY: OptionBankProposal = {
  id: "p1",
  state: "lista",
  error: null,
  groups: [
    { name: "Habilidades blandas", options: ["Trabajo en equipo", "Liderazgo"], targets: ["habilidades"], cycles: [1, 2], subjects: [] },
    { name: "Metodologías", options: ["Aula invertida"], targets: [], cycles: [], subjects: [] },
  ],
}

const added = vi.fn()

function Harness() {
  const [open, setOpen] = useState(true)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Abrir
      </button>
      <OptionBankProposalDialog open={open} onOpenChange={setOpen} targets={TARGETS} subjects={SUBJECTS} onAdded={added} />
    </>
  )
}

const mount = async () => {
  renderWithProviders(<Harness />)
  await flush()
}
const press = async (element: Element | null | undefined): Promise<void> => {
  fireEvent.click(element!)
  await flush()
}
const dialogs = () => screen.getAllByRole("dialog")
const dialog = () => dialogs()[0]!
const button = (name: string | RegExp, root: HTMLElement = dialog()) => within(root).getByRole("button", { name })
const proposed = () => within(dialog()).getAllByRole("checkbox").map((box) => [box.id ? document.querySelector(`label[for="${box.id}"]`)?.textContent : null, box.getAttribute("aria-checked")])

const instruct = (text = "Habilidades blandas") => fireEvent.change(within(dialog()).getByRole("textbox", { name: "Indicaciones" }), { target: { value: text } })

const askFor = async (proposal: OptionBankProposal) => {
  vi.mocked(requestOptionBankProposal).mockResolvedValue({ proposal: { id: proposal.id, state: "pendiente", groups: [], error: null } })
  vi.mocked(getOptionBankProposal).mockResolvedValue({ proposal })
  await mount()
  await press(within(dialog()).getByRole("checkbox", { name: "Proyecto de carrera" }))
  instruct()
  await press(button("Proponer"))
}

describe("Proponer con IA", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getCoordinationSupportDocuments).mockResolvedValue({ data: [...DOCUMENTS] })
    vi.mocked(createOptionEntry).mockImplementation(async (input) => ({ message: "Opciones agregadas.", entry: { id: `e-${input.name}`, ...input } }))
  })

  it("without support documents shows only the box to upload a file, with no extra notice", async () => {
    vi.mocked(getCoordinationSupportDocuments).mockResolvedValue({ data: [] })
    await mount()

    expect(within(dialog()).queryByRole("list", { name: "Documentos de apoyo" })).toBeNull()
    expect(document.getElementById("option-bank-proposal-file")).not.toBeNull()
    expect(dialog().textContent).not.toContain("Aún no hay documentos")
  })

  it("lists the support documents to choose and asks for one or a file before calling the AI", async () => {
    await mount()

    expect(within(dialog()).getAllByRole("checkbox").map((box) => document.querySelector(`label[for="${box.id}"]`)?.textContent)).toEqual(["Proyecto de carrera", "Perfil de egreso"])
    await press(button("Proponer"))

    expect(dialog().textContent).toContain("Marque un documento o suba un archivo")
    expect(dialog().textContent).toContain("Escriba las indicaciones para la IA")
    expect(requestOptionBankProposal).not.toHaveBeenCalled()
  })

  it("sends the chosen documents and what is wanted, then waits while the AI works", async () => {
    vi.mocked(requestOptionBankProposal).mockResolvedValue({ proposal: { id: "p1", state: "pendiente", groups: [], error: null } })
    vi.mocked(getOptionBankProposal).mockResolvedValue({ proposal: { id: "p1", state: "pendiente", groups: [], error: null } })
    await mount()

    await press(within(dialog()).getByRole("checkbox", { name: "Perfil de egreso" }))
    fireEvent.change(within(dialog()).getByRole("textbox", { name: "Indicaciones" }), { target: { value: "  valores  " } })
    await press(button("Proponer"))

    expect(requestOptionBankProposal).toHaveBeenCalledWith({ documents: ["d2"], file: null, request: "valores" })
    expect(getOptionBankProposal).toHaveBeenCalledWith("p1")
    expect(dialog().textContent).toContain("La IA está leyendo los documentos")
    expect(within(dialog()).queryByRole("button", { name: "Proponer" })).toBeNull()
  })

  it("can send only an uploaded file", async () => {
    vi.mocked(requestOptionBankProposal).mockResolvedValue({ proposal: { id: "p1", state: "pendiente", groups: [], error: null } })
    vi.mocked(getOptionBankProposal).mockResolvedValue({ proposal: { id: "p1", state: "pendiente", groups: [], error: null } })
    await mount()
    const file = new File(["%PDF-1.4"], "perfil.pdf", { type: "application/pdf" })

    fireEvent.change(document.getElementById("option-bank-proposal-file")!, { target: { files: [file] } })
    await flush()
    instruct("Metodologías")
    await press(button("Proponer"))

    expect(requestOptionBankProposal).toHaveBeenCalledWith({ documents: [], file, request: "Metodologías" })
  })

  it("shows the server's reason when the AI is not available", async () => {
    vi.mocked(requestOptionBankProposal).mockRejectedValue(new ApiError("Datos inválidos", 422, { proposal: ["La IA no está disponible por ahora. Inténtelo más tarde."] }))
    await mount()
    await press(within(dialog()).getByRole("checkbox", { name: "Proyecto de carrera" }))
    instruct()

    await press(button("Proponer"))

    expect(dialog().textContent).toContain("La IA no está disponible por ahora")
  })

  it("shows a failed proposal and lets ask again", async () => {
    await askFor({ id: "p1", state: "fallida", groups: [], error: "La IA está ocupada. Inténtelo en unos minutos." })

    expect(dialog().textContent).toContain("La IA está ocupada")
    expect(button("Proponer")).toBeTruthy()
  })

  it("lists the proposed groups, all marked, with their options and how many fields", async () => {
    await askFor(READY)

    expect(proposed()).toEqual([
      ["Habilidades blandas", "true"],
      ["Metodologías", "true"],
    ])
    const list = within(dialog()).getByRole("list", { name: "Grupos propuestos" })
    expect(list.textContent).toContain("2 opciones · En 1 campo · Ciclos 1 y 2")
    expect(list.textContent).toContain("Trabajo en equipo · Liderazgo")
    expect(list.textContent).toContain("1 opción · En ningún campo · Todas las materias")
    expect(button("Agregar 2 grupos")).toBeTruthy()
  })

  it("adds only the marked groups to the bank, one by one", async () => {
    await askFor(READY)

    await press(within(dialog()).getByRole("checkbox", { name: "Metodologías" }))
    await press(button("Agregar 1 grupo"))

    expect(createOptionEntry).toHaveBeenCalledTimes(1)
    expect(createOptionEntry).toHaveBeenCalledWith({ name: "Habilidades blandas", options: ["Trabajo en equipo", "Liderazgo"], targets: ["habilidades"], cycles: [1, 2], subjects: [] }, null)
    expect(added).toHaveBeenCalledWith([{ id: "e-Habilidades blandas", name: "Habilidades blandas", options: ["Trabajo en equipo", "Liderazgo"], targets: ["habilidades"], cycles: [1, 2], subjects: [] }])
    expect(toast.success).toHaveBeenCalledWith("1 grupo agregado.")
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("asks to mark a group when none is marked", async () => {
    await askFor(READY)
    await press(within(dialog()).getByRole("checkbox", { name: "Habilidades blandas" }))
    await press(within(dialog()).getByRole("checkbox", { name: "Metodologías" }))

    await press(button("Agregar"))

    expect(dialog().textContent).toContain("Marque al menos un grupo")
    expect(createOptionEntry).not.toHaveBeenCalled()
  })

  it("edits a proposed group in the screen without saving it until «Agregar»", async () => {
    await askFor(READY)

    await press(button("Editar Metodologías"))
    const edit = dialogs().at(-1)!
    expect(within(edit).getByRole("heading").textContent).toBe("Editar grupo")
    expect(within(edit).queryByRole("button", { name: "Eliminar grupo" })).toBeNull()
    fireEvent.change(within(edit).getByRole("textbox", { name: "Nombre del grupo" }), { target: { value: "Métodos activos" } })
    await press(button("Siguiente", edit))
    await press(within(edit).getByRole("checkbox", { name: "7. Metodología" }))
    await press(button("Siguiente", edit))
    await press(button("Guardar", edit))

    expect(createOptionEntry).not.toHaveBeenCalled()
    expect(dialogs()).toHaveLength(1)
    expect(within(dialog()).getByRole("list", { name: "Grupos propuestos" }).textContent).toContain("Métodos activos1 opción · En 1 campo · Todas las materias")
    await press(button("Agregar 2 grupos"))
    expect(createOptionEntry).toHaveBeenCalledWith({ name: "Métodos activos", options: ["Aula invertida"], targets: ["metodologia"], cycles: [], subjects: [] }, null)
  })

  it("keeps the groups that could not be added and says why", async () => {
    vi.mocked(createOptionEntry)
      .mockResolvedValueOnce({ message: "Opciones agregadas.", entry: { id: "e1", ...READY.groups[0]! } })
      .mockRejectedValueOnce(new ApiError("El proyecto de carrera no se puede editar con el proceso de sílabos finalizado.", 422, {}))
    await askFor(READY)

    await press(button("Agregar 2 grupos"))

    expect(added).toHaveBeenCalledWith([{ id: "e1", ...READY.groups[0]! }])
    expect(proposed()).toEqual([["Metodologías", "true"]])
    expect(dialog().textContent).toContain("No se agregaron: «Metodologías»")
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("«Pedir otra propuesta» goes back to the request", async () => {
    await askFor(READY)

    await press(button("Pedir otra propuesta"))

    expect(button("Proponer")).toBeTruthy()
    expect(within(dialog()).queryByRole("list", { name: "Grupos propuestos" })).toBeNull()
  })
})
