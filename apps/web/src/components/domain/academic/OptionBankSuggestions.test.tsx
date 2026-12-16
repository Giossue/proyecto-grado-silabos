import { fireEvent, screen, within } from "@testing-library/react"
import { QueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client"
import { createOptionEntry, getOptionBankProposal, optionBankKeys, requestOptionBankProposal, type OptionBank, type OptionBankProposal } from "@/api/option-bank"
import { getCoordinationSupportDocuments } from "@/api/support-documents"
import { OptionBankSuggestions } from "@/components/domain/academic/OptionBankSuggestions"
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

const STORAGE_KEY = "option-bank-suggestions"
const TARGETS = [
  { id: "habilidades", label: "Habilidades blandas", group: "5. Habilidades blandas" },
  { id: "metodologia", label: "7.1 Metodología", group: "7. Metodología" },
]
const SUBJECTS = [{ id: "s1", code: "SW-B1-002", name: "Álgebra Lineal", cycle: 1, malla: "SW-2024" }]
const DOCUMENTS = [
  { id: "d1", title: "Proyecto de carrera", size: 10, view: "lista", uploaded_at: "2026-12-01T00:00:00Z", ai_readable: true },
  { id: "d2", title: "Perfil de egreso", size: 10, view: "lista", uploaded_at: "2026-12-01T00:00:00Z", ai_readable: false },
] as const
const PENDING: OptionBankProposal = { id: "p1", state: "pendiente", groups: [], error: null }
const READY: OptionBankProposal = {
  id: "p1",
  state: "lista",
  error: null,
  groups: [
    { name: "Habilidades blandas", options: ["Trabajo en equipo", "Liderazgo"], targets: ["habilidades"], cycles: [1, 2], subjects: [] },
    { name: "Metodologías", options: ["Aula invertida"], targets: [], cycles: [], subjects: [] },
  ],
}
const BANK: OptionBank = { entries: [], targets: TARGETS, subjects: SUBJECTS }

let client: QueryClient

function Harness({ initiallyOpen }: { initiallyOpen: boolean }) {
  const [open, setOpen] = useState(initiallyOpen)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Sugerir grupos
      </button>
      <OptionBankSuggestions open={open} onOpenChange={setOpen} targets={TARGETS} subjects={SUBJECTS} />
    </>
  )
}

const mount = async (open = true) => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(optionBankKeys.bank(null), BANK)
  renderWithProviders(<Harness initiallyOpen={open} />, { queryClient: client })
  await flush()
}
const showing = async (proposal: OptionBankProposal, done: number[] = []) => {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ id: proposal.id, done }))
  vi.mocked(getOptionBankProposal).mockResolvedValue({ proposal })
  await mount(false)
}
const press = async (element: Element | null | undefined): Promise<void> => {
  fireEvent.click(element!)
  await flush()
}
const dialogs = () => screen.getAllByRole("dialog")
const dialog = () => dialogs()[0]!
const button = (name: string | RegExp, root: HTMLElement = dialog()) => within(root).getByRole("button", { name })
const section = () => screen.queryByRole("region", { name: "Sugerencias de la IA" })
const cardNames = () => [...document.querySelectorAll("[data-suggestion] h3")].map((title) => title.textContent)
const instruct = (text = "Habilidades blandas") => fireEvent.change(within(dialog()).getByRole("textbox", { name: "Indicaciones" }), { target: { value: text } })
const bankNames = () => client.getQueryData<OptionBank>(optionBankKeys.bank(null))?.entries.map((entry) => entry.name)

describe("Sugerir grupos", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.localStorage.clear()
    vi.mocked(getCoordinationSupportDocuments).mockResolvedValue({ data: [...DOCUMENTS] })
    vi.mocked(createOptionEntry).mockImplementation(async (input) => ({ message: "Opciones agregadas.", entry: { id: `e-${input.name}`, ...input } }))
  })

  it("shows nothing until something is asked", async () => {
    await mount(false)

    expect(section()).toBeNull()
    expect(getOptionBankProposal).not.toHaveBeenCalled()
  })

  it("without support documents shows only the box to upload a file", async () => {
    vi.mocked(getCoordinationSupportDocuments).mockResolvedValue({ data: [] })
    await mount()

    expect(within(dialog()).queryByRole("list", { name: "Documentos de apoyo" })).toBeNull()
    expect(document.getElementById("option-bank-proposal-file")).not.toBeNull()
  })

  it("asks for a document or a file and the instructions before calling the AI", async () => {
    await mount()

    expect(within(dialog()).getAllByRole("checkbox").map((box) => document.querySelector(`label[for="${box.id}"]`)?.textContent)).toEqual(["Proyecto de carrera", "Perfil de egreso"])
    await press(button("Sugerir"))

    expect(dialog().textContent).toContain("Marque un documento o suba un archivo")
    expect(dialog().textContent).toContain("Escriba las indicaciones para la IA")
    expect(requestOptionBankProposal).not.toHaveBeenCalled()
  })

  it("sends the request, closes the window and shows waiting cards above the bank", async () => {
    vi.mocked(requestOptionBankProposal).mockResolvedValue({ proposal: PENDING })
    vi.mocked(getOptionBankProposal).mockResolvedValue({ proposal: PENDING })
    await mount()

    await press(within(dialog()).getByRole("checkbox", { name: "Perfil de egreso" }))
    instruct("  valores  ")
    await press(button("Sugerir"))

    expect(requestOptionBankProposal).toHaveBeenCalledWith({ documents: ["d2"], file: null, request: "valores" })
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(section()!.textContent).toContain("La IA está leyendo los documentos")
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY)!)).toEqual({ id: "p1", done: [] })
  })

  it("can send only an uploaded file", async () => {
    vi.mocked(requestOptionBankProposal).mockResolvedValue({ proposal: PENDING })
    vi.mocked(getOptionBankProposal).mockResolvedValue({ proposal: PENDING })
    await mount()
    const file = new File(["%PDF-1.4"], "perfil.pdf", { type: "application/pdf" })

    fireEvent.change(document.getElementById("option-bank-proposal-file")!, { target: { files: [file] } })
    await flush()
    instruct("Metodologías")
    await press(button("Sugerir"))

    expect(requestOptionBankProposal).toHaveBeenCalledWith({ documents: [], file, request: "Metodologías" })
  })

  it("keeps the window open with the server's reason when the AI is not available", async () => {
    vi.mocked(requestOptionBankProposal).mockRejectedValue(new ApiError("Datos inválidos", 422, { proposal: ["La IA no está disponible por ahora. Inténtelo más tarde."] }))
    await mount()
    await press(within(dialog()).getByRole("checkbox", { name: "Proyecto de carrera" }))
    instruct()

    await press(button("Sugerir"))

    expect(dialog().textContent).toContain("La IA no está disponible por ahora")
    expect(section()).toBeNull()
  })

  it("shows each suggested group as a card with its options, fields and subjects", async () => {
    await showing(READY)

    expect(cardNames()).toEqual(["Habilidades blandas", "Metodologías"])
    expect(section()!.textContent).toContain("2 opciones · En 1 campo · Ciclos 1 y 2")
    expect(section()!.textContent).toContain("Trabajo en equipo · Liderazgo")
    expect(section()!.textContent).toContain("1 opción · En ningún campo · Todas las materias")
  })

  it("«Aceptar» adds the group to the bank and removes its card", async () => {
    await showing(READY)

    await press(screen.getByRole("button", { name: "Aceptar Habilidades blandas" }))

    expect(createOptionEntry).toHaveBeenCalledWith({ name: "Habilidades blandas", options: ["Trabajo en equipo", "Liderazgo"], targets: ["habilidades"], cycles: [1, 2], subjects: [] }, null)
    expect(bankNames()).toEqual(["Habilidades blandas"])
    expect(toast.success).toHaveBeenCalledWith("Opciones agregadas.")
    expect(cardNames()).toEqual(["Metodologías"])
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY)!)).toEqual({ id: "p1", done: [0] })
  })

  it("«Descartar» removes the card without saving, and the last one closes the section", async () => {
    await showing(READY)

    await press(screen.getByRole("button", { name: "Descartar Metodologías" }))
    expect(cardNames()).toEqual(["Habilidades blandas"])
    await press(screen.getByRole("button", { name: "Descartar Habilidades blandas" }))

    expect(createOptionEntry).not.toHaveBeenCalled()
    expect(section()).toBeNull()
    expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it("«Descartar todas» clears the suggestions", async () => {
    await showing(READY)

    await press(screen.getByRole("button", { name: "Descartar todas" }))

    expect(section()).toBeNull()
    expect(createOptionEntry).not.toHaveBeenCalled()
  })

  it("does not show again the cards already accepted or discarded", async () => {
    await showing(READY, [0])

    expect(cardNames()).toEqual(["Metodologías"])
  })

  it("«Editar» opens the group window and saving adds the edited group", async () => {
    await showing(READY)

    await press(screen.getByRole("button", { name: "Editar Metodologías" }))
    const edit = dialog()
    expect(within(edit).queryByRole("button", { name: "Eliminar grupo" })).toBeNull()
    fireEvent.change(within(edit).getByRole("textbox", { name: "Nombre del grupo" }), { target: { value: "Métodos activos" } })
    await press(button("Siguiente", edit))
    await press(within(edit).getByRole("checkbox", { name: "7. Metodología" }))
    await press(button("Siguiente", edit))
    await press(button("Guardar", edit))

    expect(createOptionEntry).toHaveBeenCalledWith({ name: "Métodos activos", options: ["Aula invertida"], targets: ["metodologia"], cycles: [], subjects: [] }, null)
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(cardNames()).toEqual(["Habilidades blandas"])
  })

  it("keeps the card with the reason when the group cannot be added", async () => {
    vi.mocked(createOptionEntry).mockRejectedValue(new ApiError("El proyecto de carrera no se puede editar con el proceso de sílabos finalizado.", 422, {}))
    await showing(READY)

    await press(screen.getByRole("button", { name: "Aceptar Metodologías" }))

    expect(cardNames()).toEqual(["Habilidades blandas", "Metodologías"])
    expect(section()!.textContent).toContain("no se puede editar con el proceso de sílabos finalizado")
    expect(toast.success).not.toHaveBeenCalled()
  })

  it("a failed request says why and «Intentar de nuevo» opens the window again", async () => {
    await showing({ id: "p1", state: "fallida", groups: [], error: "La IA está ocupada. Inténtelo en unos minutos." })

    expect(section()!.textContent).toContain("La IA está ocupada")

    await press(screen.getByRole("button", { name: "Intentar de nuevo" }))

    expect(button("Sugerir")).toBeTruthy()
  })

  it("says so when the AI found nothing new", async () => {
    await showing({ id: "p1", state: "lista", groups: [], error: null })

    expect(section()!.textContent).toContain("La IA no encontró grupos nuevos para sugerir")

    await press(screen.getByRole("button", { name: "Cerrar" }))

    expect(section()).toBeNull()
  })
})
