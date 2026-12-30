import { act, fireEvent, screen, within } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client"
import {
  deleteSupportDocument,
  downloadSupportDocument,
  getCoordinationSupportDocuments,
  processSupportDocument,
  uploadSupportDocument,
  viewSupportDocument,
  type CareerSupportDocuments,
  type StoredSupportDocument,
  type SupportDocumentEntry,
  type SupportDocumentStage,
} from "@/api/support-documents"
import { SupportDocumentsPanel } from "@/components/domain/academic/SupportDocumentsPanel"
import { toast } from "@/lib/toast"
import { createTestQueryClient, flush, renderWithProviders } from "@/test/render"

vi.mock("@/api/support-documents", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/support-documents")>()),
  getCoordinationSupportDocuments: vi.fn(),
  uploadSupportDocument: vi.fn(),
  processSupportDocument: vi.fn(),
  deleteSupportDocument: vi.fn(),
  viewSupportDocument: vi.fn(),
  downloadSupportDocument: vi.fn(),
}))
vi.mock("@/lib/toast", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

const stored = (id: string, title: string, stage: SupportDocumentStage = "listo"): StoredSupportDocument => ({ id, title, file_name: `${id}.pdf`, size: 2048, stage, uploaded_at: "2026-11-02T15:00:00Z" })
const entry = (id: string, name: string, over: Partial<SupportDocumentEntry> = {}): SupportDocumentEntry => ({ id, name, hint: null, institutional: false, document: null, ...over })
const PROJECT = entry("t1", "Proyecto de carrera", { hint: "El proyecto vigente.", document: stored("d1", "Proyecto de carrera") })
const SKILLS = entry("t2", "Habilidades blandas")
const TOOLS = entry("t3", "TIC y TAC")
const RULES = entry("t4", "Reglamento de evaluación", { institutional: true, document: stored("d4", "Reglamento de evaluación") })

const career = (data: SupportDocumentEntry[]): CareerSupportDocuments => ({ data, career: "c-1" })

const list = vi.mocked(getCoordinationSupportDocuments)
const mount = async (careerId: string | null = null) => {
  const view = renderWithProviders(<SupportDocumentsPanel careerId={careerId} />)
  await flush()
  return view
}
const row = (name: string): HTMLElement => screen.getByText(name, { selector: "label" }).closest("li")!
const chips = (name: string): Array<string | null> => [...row(name).querySelectorAll('[data-slot="badge"], button.cursor-help')].map((chip) => chip.textContent)
const menuButton = (name: string): HTMLElement => screen.getByRole("button", { name: `Acciones para ${name}` })
const openMenu = async (name: string): Promise<Array<string | null>> => {
  fireEvent.pointerDown(menuButton(name), { button: 0, ctrlKey: false, pointerType: "mouse" })
  await flush()
  return screen.getAllByRole("menuitem").map((item) => item.textContent)
}
const choose = async (name: string, action: string): Promise<void> => {
  await openMenu(name)
  fireEvent.click(screen.getByRole("menuitem", { name: action }))
  await flush()
}
const problem = (name: string): string | null | undefined => row(name).querySelector('[data-slot="field-error"]')?.textContent
const input = (name: string): HTMLInputElement => row(name).querySelector<HTMLInputElement>('input[type="file"]')!
const pick = async (name: string, file: File): Promise<void> => {
  fireEvent.change(input(name), { target: { files: [file] } })
  await flush()
}
const pdf = (name = "nuevo.pdf"): File => new File(["%PDF"], name, { type: "application/pdf" })
const wait = (ms: number): Promise<void> => act(async () => { await vi.advanceTimersByTimeAsync(ms) })

describe("Documentos de apoyo de la carrera", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    list.mockReset().mockResolvedValue(career([PROJECT, SKILLS, TOOLS, RULES]))
    URL.createObjectURL = vi.fn(() => "blob:vista")
    URL.revokeObjectURL = vi.fn()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it("al subir un archivo vuelve a preguntar qué falta, para quitar el punto rojo del menú", async () => {
    const queryClient = createTestQueryClient()
    const refresh = vi.spyOn(queryClient, "invalidateQueries")
    vi.mocked(uploadSupportDocument).mockResolvedValue({ message: "Documento subido.", document: stored("d2", "Habilidades blandas") })
    renderWithProviders(<SupportDocumentsPanel />, { queryClient })
    await flush()
    expect(refresh).not.toHaveBeenCalled()
    fireEvent.change(input("Habilidades blandas"), { target: { files: [pdf()] } })
    await flush()

    expect(refresh).toHaveBeenCalledWith({ queryKey: ["notifications", "pending"] })
  })

  it("es un formulario con una entrada por cada documento que pide Administración", async () => {
    await mount()

    expect([...document.querySelectorAll("li label")].map((label) => label.firstChild?.textContent)).toEqual(["Proyecto de carrera", "Habilidades blandas", "TIC y TAC", "Reglamento de evaluación"])
    expect(row("Proyecto de carrera").textContent).toContain("El proyecto vigente")
    expect(row("Proyecto de carrera").textContent).toContain("d1.pdf")
    expect(row("Proyecto de carrera").textContent).toMatch(/2 KB · Subido el .*2026/)
    expect([chips("Proyecto de carrera"), chips("Habilidades blandas"), chips("TIC y TAC"), chips("Reglamento de evaluación")]).toEqual([["Listo"], ["Requerido"], ["Requerido"], ["Listo", "Institucional"]])
    expect(row("Proyecto de carrera").querySelectorAll("[data-table-actions]")).toHaveLength(1)
    expect(document.querySelector('[data-slot="attachment"] [data-table-actions]')).toBeNull()
    expect(input("Habilidades blandas").accept).toBe("application/pdf,.pdf")
    expect(input("Habilidades blandas").id).toBe(row("Habilidades blandas").querySelector("label")!.htmlFor)
  })

  it("lo institucional se ve y se descarga, pero no se cambia", async () => {
    list.mockResolvedValue(career([PROJECT, RULES, entry("t5", "Código de ética", { institutional: true })]))
    await mount()

    expect(within(row("Código de ética")).queryByRole("button", { name: /Código de ética/ })).toBeNull()
    expect(row("Código de ética").textContent).toContain("Pendiente de carga por Administración")
    expect(chips("Código de ética")).toEqual(["Institucional"])
    expect(document.querySelector('input[type="file"]')).toBeNull()

    expect(await openMenu("Reglamento de evaluación")).toEqual(["Ver", "Descargar"])
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" })
    await flush()
    expect(await openMenu("Proyecto de carrera")).toEqual(["Ver", "Descargar", "Actualizar", "Eliminar"])
  })

  it("al elegir un PDF se sube enseguida y la entrada pasa a mostrarlo", async () => {
    let finish: (value: { message: string; document: StoredSupportDocument }) => void = () => {}
    vi.mocked(uploadSupportDocument).mockReturnValue(new Promise((resolve) => (finish = resolve)))
    await mount()

    const file = pdf("guia.pdf")
    await pick("Habilidades blandas", file)
    expect(uploadSupportDocument).toHaveBeenCalledWith("/coordination/support-documents/t2?career=c-1", file)
    expect(row("Habilidades blandas").querySelector('[data-slot="attachment"]')!.getAttribute("data-state")).toBe("uploading")
    expect(input("Habilidades blandas").disabled).toBe(true)

    finish({ message: "Documento subido.", document: stored("d2", "Habilidades blandas", "en_cola") })
    await flush()
    expect(chips("Habilidades blandas")).toEqual(["En cola"])
    expect(row("Habilidades blandas").textContent).toContain("d2.pdf")
    expect(toast.success).toHaveBeenCalledWith("Documento subido")
  })

  it("solo admite PDF, y si el servidor lo rechaza dice por qué y deja intentar otra vez", async () => {
    vi.mocked(uploadSupportDocument).mockRejectedValue(new ApiError("Suba un PDF.", 422, { file: ["Suba un PDF."] }))
    await mount()

    await pick("Habilidades blandas", new File(["x"], "guia.docx"))
    expect(uploadSupportDocument).not.toHaveBeenCalled()
    expect(problem("Habilidades blandas")).toBe("Seleccione un archivo PDF")

    await pick("Habilidades blandas", new File([new Uint8Array(5 * 1024 * 1024 + 1)], "grande.pdf", { type: "application/pdf" }))
    expect(uploadSupportDocument).not.toHaveBeenCalled()
    expect(problem("Habilidades blandas")).toBe("El PDF no puede superar los 5 MB")

    await pick("Habilidades blandas", pdf())
    expect(problem("Habilidades blandas")).toBe("Suba un PDF")
    expect(input("Habilidades blandas").disabled).toBe(false)
    expect(chips("Habilidades blandas")).toEqual(["Requerido"])
  })

  it("«Actualizar» pide otro PDF en su lugar, y «Cancelar» deja el que estaba", async () => {
    vi.mocked(uploadSupportDocument).mockResolvedValue({ message: "Documento actualizado.", document: { ...stored("d1", "Proyecto de carrera", "leyendo"), file_name: "nuevo.pdf" } })
    await mount()

    await choose("Proyecto de carrera", "Actualizar")
    expect(input("Proyecto de carrera")).not.toBeNull()
    fireEvent.click(within(row("Proyecto de carrera")).getByRole("button", { name: "Cancelar" }))
    expect(row("Proyecto de carrera").textContent).toContain("d1.pdf")
    expect(document.activeElement).toBe(menuButton("Proyecto de carrera"))

    await choose("Proyecto de carrera", "Actualizar")
    await pick("Proyecto de carrera", pdf())
    expect(row("Proyecto de carrera").textContent).toContain("nuevo.pdf")
    expect(chips("Proyecto de carrera")).toEqual(["Procesando con IA"])
    expect(row("Proyecto de carrera").querySelector('button.cursor-help [data-slot="spinner"]')).not.toBeNull()
  })

  it("se elimina tras confirmar, y vuelve a salir «Requerido»", async () => {
    vi.mocked(deleteSupportDocument).mockRejectedValueOnce(new Error("sin red")).mockResolvedValue({ message: "Documento eliminado." })
    await mount()

    await choose("Proyecto de carrera", "Eliminar")
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancelar" }))
    await flush()
    expect(deleteSupportDocument).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(menuButton("Proyecto de carrera"))

    await choose("Proyecto de carrera", "Eliminar")
    const dialog = screen.getByRole("dialog")
    expect(dialog.textContent).toContain("Eliminar el archivo de «Proyecto de carrera»")
    fireEvent.click(within(dialog).getByRole("button", { name: "Eliminar" }))
    await flush()
    expect(screen.getByRole("dialog").textContent).toContain("No se pudo eliminar el documento")

    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Eliminar" }))
    await flush()
    expect(deleteSupportDocument).toHaveBeenLastCalledWith("/coordination/support-documents/t1?career=c-1")
    expect(chips("Proyecto de carrera")).toEqual(["Requerido"])
    expect(input("Proyecto de carrera")).not.toBeNull()
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cargar archivo PDF de Proyecto de carrera" }))
  })

  it("al pulsar el archivo se abre en el visor de la app, y desde el menú se descarga con el nombre del documento", async () => {
    const tab = { location: { href: "" }, close: vi.fn(), focus: vi.fn() }
    vi.spyOn(window, "open").mockReturnValue(tab as unknown as Window)
    const saved = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined)
    let arrive: (file: Blob) => void = () => {}
    vi.mocked(viewSupportDocument).mockReturnValue(new Promise((resolve) => (arrive = resolve)))
    vi.mocked(downloadSupportDocument).mockResolvedValue(new Blob(["%PDF"], { type: "application/pdf" }))
    await mount()
    const opener = screen.getByRole("button", { name: "Ver Reglamento de evaluación" })
    const loading = (): Element | null => row("Reglamento de evaluación").querySelector('[data-slot="attachment-media"] [data-slot="spinner"]')

    fireEvent.click(opener)
    fireEvent.click(opener)
    expect(viewSupportDocument).toHaveBeenCalledExactlyOnceWith("d4")
    expect(loading()).not.toBeNull()
    arrive(new Blob(["%PDF"], { type: "application/pdf" }))
    await flush()
    expect(tab.location.href).toBe("/visor-pdf?archivo=blob%3Avista")
    expect(loading()).toBeNull()

    await choose("Reglamento de evaluación", "Descargar")
    expect((saved.mock.contexts.at(-1) as HTMLAnchorElement).download).toBe("Reglamento de evaluación.pdf")
  })

  it("mientras la IA lee un documento la pantalla se actualiza sola, y al terminar deja de preguntar", async () => {
    vi.useFakeTimers()
    const reading = (stage: SupportDocumentStage) => career([{ ...PROJECT, document: stored("d1", "Proyecto de carrera", stage) }])
    list.mockResolvedValue(reading("en_cola"))
    renderWithProviders(<SupportDocumentsPanel />)
    await wait(0)
    expect(chips("Proyecto de carrera")).toEqual(["En cola"])

    list.mockResolvedValue(reading("leyendo"))
    await wait(4000)
    expect(chips("Proyecto de carrera")).toEqual(["Procesando con IA"])

    list.mockResolvedValue(reading("listo"))
    await wait(4000)
    expect(chips("Proyecto de carrera")).toEqual(["Listo"])

    const asked = list.mock.calls.length
    await wait(60_000)
    expect(list.mock.calls.length).toBe(asked)
  })

  it("explica por qué un documento quedó sin lectura de la IA", async () => {
    list.mockResolvedValue(career([{ ...PROJECT, document: stored("d1", "Proyecto de carrera", "sin_lectura") }, { ...RULES, document: stored("d4", "Reglamento de evaluación", "sin_lectura") }]))
    await mount()

    const [own, institutional] = screen.getAllByRole("button", { name: "Sin procesar por la IA" })
    fireEvent.focus(own!)
    expect((await screen.findByRole("tooltip")).textContent).toContain("use «Volver a procesar»")
    fireEvent.blur(own!)
    fireEvent.focus(institutional!)
    expect((await screen.findByRole("tooltip")).textContent).toContain("consultará el PDF directamente")
    expect(screen.getByRole("tooltip").textContent).not.toContain("Volver a procesar")
  })

  it("vuelve a procesar solo el documento propio que la IA no pudo leer, y muestra su nuevo estado", async () => {
    list.mockResolvedValue(career([{ ...PROJECT, document: stored("d1", "Proyecto de carrera", "sin_lectura") }, { ...RULES, document: stored("d4", "Reglamento de evaluación", "sin_lectura") }]))
    vi.mocked(processSupportDocument).mockRejectedValueOnce(new ApiError("No se pudo procesar el documento. Inténtelo de nuevo.", 503)).mockResolvedValue({ message: "El documento se está procesando de nuevo.", stage: "en_cola" })
    await mount()
    expect(await openMenu("Reglamento de evaluación")).not.toContain("Volver a procesar")
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" })
    await flush()

    await choose("Proyecto de carrera", "Volver a procesar")
    expect(toast.error).toHaveBeenCalledWith("No se pudo procesar el documento. Inténtelo de nuevo")
    expect(chips("Proyecto de carrera")).toEqual(["Sin procesar por la IA"])

    await choose("Proyecto de carrera", "Volver a procesar")
    expect(processSupportDocument).toHaveBeenLastCalledWith("d1")
    expect(toast.success).toHaveBeenCalledWith("El documento se está procesando de nuevo")
    expect(chips("Proyecto de carrera")).toEqual(["En cola"])
    expect(await openMenu("Proyecto de carrera")).not.toContain("Volver a procesar")
  })

  it("con el teclado, el foco sigue en la entrada al actualizar, al subir y al fallar, y el botón dice de qué documento es", async () => {
    vi.mocked(uploadSupportDocument).mockRejectedValueOnce(new ApiError("La carrera activa cambió en otra pestaña. Recargue la página.", 409)).mockResolvedValue({ message: "Documento actualizado.", document: stored("d1", "Proyecto de carrera") })
    await mount()
    await choose("Proyecto de carrera", "Actualizar")
    const dropzone = (): HTMLElement => screen.getByRole("button", { name: "Cargar archivo PDF de Proyecto de carrera" })
    expect(document.activeElement).toBe(dropzone())

    await pick("Proyecto de carrera", pdf())
    expect(document.activeElement).toBe(dropzone())
    const alert = within(row("Proyecto de carrera")).getByRole("alert")
    expect(alert.textContent).toBe("La carrera activa cambió en otra pestaña. Recargue la página")
    expect(dropzone().getAttribute("aria-describedby")!.split(" ")).toContain(alert.id)

    await pick("Proyecto de carrera", pdf())
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Ver Proyecto de carrera" }))
  })

  it("no mueve el foco si la persona ya pasó a otra entrada mientras se subía", async () => {
    let finish: (value: { message: string; document: StoredSupportDocument }) => void = () => {}
    vi.mocked(uploadSupportDocument).mockReturnValue(new Promise((resolve) => (finish = resolve)))
    await mount()
    await pick("Habilidades blandas", pdf())
    const elsewhere = screen.getByRole("button", { name: "Ver Reglamento de evaluación" })
    elsewhere.focus()

    finish({ message: "Documento subido.", document: stored("d2", "Habilidades blandas") })
    await flush()
    expect(chips("Habilidades blandas")).toEqual(["Listo"])
    expect(document.activeElement).toBe(elsewhere)
  })

  it("una consulta que salió antes de subir no borra de la pantalla lo recién subido", async () => {
    vi.useFakeTimers()
    const before = career([{ ...PROJECT, document: stored("d1", "Proyecto de carrera", "leyendo") }, SKILLS])
    list.mockResolvedValue(before)
    renderWithProviders(<SupportDocumentsPanel />)
    await wait(0)

    let late: (value: CareerSupportDocuments) => void = () => {}
    list.mockReturnValueOnce(new Promise((resolve) => (late = resolve)))
    await wait(4000)
    vi.mocked(uploadSupportDocument).mockResolvedValue({ message: "Documento subido.", document: stored("d2", "Habilidades blandas", "en_cola") })
    fireEvent.change(input("Habilidades blandas"), { target: { files: [pdf()] } })
    await wait(0)
    expect(chips("Habilidades blandas")).toEqual(["En cola"])
    late(before)
    await wait(0)
    expect(chips("Habilidades blandas")).toEqual(["En cola"])
  })

  it("Administración sube los de una carrera en la dirección de esa carrera", async () => {
    vi.mocked(uploadSupportDocument).mockResolvedValue({ message: "Documento subido.", document: stored("d2", "Habilidades blandas") })
    await mount("c-9")
    await pick("Habilidades blandas", pdf())

    expect(list).toHaveBeenCalledWith("c-9")
    expect(vi.mocked(uploadSupportDocument).mock.calls[0][0]).toBe("/admin/careers/c-9/support-documents/t2")
  })

  it("mientras carga guarda el sitio de las entradas, y sin documentos definidos lo dice", async () => {
    let resolve: (value: CareerSupportDocuments) => void = () => {}
    list.mockReturnValue(new Promise((done) => (resolve = done)))
    await mount()
    expect(document.querySelectorAll('[data-skeleton="support-document"]')).toHaveLength(4)

    resolve(career([]))
    await flush()
    expect(document.body.textContent).toContain("No hay documentos requeridos")
  })

  it("si la lista no carga, deja intentarlo otra vez", async () => {
    list.mockRejectedValue(new Error("sin red"))
    await mount()
    expect(document.body.textContent).toContain("No se pudieron cargar los documentos")
  })
})
