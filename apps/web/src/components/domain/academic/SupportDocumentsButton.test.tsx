import { fireEvent, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { downloadSupportDocument, getTeacherSupportDocuments, viewSupportDocument, type SupportDocument } from "@/api/support-documents"
import { SupportDocumentsButton } from "@/components/domain/academic/SupportDocumentsButton"
import { flush, renderWithProviders } from "@/test/render"

vi.mock("@/api/support-documents", () => ({
  getTeacherSupportDocuments: vi.fn(),
  viewSupportDocument: vi.fn(),
  downloadSupportDocument: vi.fn(),
}))
vi.mock("@/lib/toast", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

const doc = (id: string, title: string, view: SupportDocument["view"] = "lista"): SupportDocument => ({
  id,
  title,
  view,
  size: 2048,
  uploaded_at: "2026-11-02T15:00:00Z",
  ai_readable: true,
})
const dialog = (): HTMLElement | null => document.body.querySelector<HTMLElement>('[role="dialog"]')
const mountButton = async () => {
  renderWithProviders(<SupportDocumentsButton />)
  await flush()
}
const openList = async () => {
  expect(screen.getByRole("button", { name: "Documentos de apoyo" }).textContent).toBe("Documentos de apoyo")
  fireEvent.click(screen.getByRole("button", { name: "Documentos de apoyo" }))
  await flush()
}

describe("Botón «Documentos de apoyo» del docente", () => {
  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => "blob:vista")
    URL.revokeObjectURL = vi.fn()
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("no aparece si la coordinación no subió documentos", async () => {
    vi.mocked(getTeacherSupportDocuments).mockResolvedValue({ data: [] })
    await mountButton()

    expect(screen.queryByRole("button", { name: "Documentos de apoyo" })).toBeNull()
  })

  it("no aparece si la lista no se pudo cargar", async () => {
    vi.mocked(getTeacherSupportDocuments).mockRejectedValue(new Error("sin red"))
    await mountButton()

    expect(screen.queryByRole("button", { name: "Documentos de apoyo" })).toBeNull()
  })

  it("con documentos, el botón abre un modal con cada archivo y cada uno se abre en una ventana aparte", async () => {
    vi.mocked(getTeacherSupportDocuments).mockResolvedValue({ data: [doc("d1", "Proyecto de carrera"), doc("d2", "Guía TIC y TAC")] })
    const tab = { location: { href: "" }, close: vi.fn(), focus: vi.fn() }
    vi.spyOn(window, "open").mockReturnValue(tab as unknown as Window)
    vi.mocked(viewSupportDocument).mockResolvedValue(new Blob(["%PDF-1.4"], { type: "application/pdf" }))
    await mountButton()

    await openList()
    expect(dialog()?.textContent).toContain("Documentos de apoyo")
    expect(dialog()?.textContent).toContain("Proyecto de carrera")
    expect(dialog()?.textContent).toContain("Guía TIC y TAC")
    expect(dialog()?.textContent).not.toContain("KB")
    expect(dialog()!.querySelector('button[aria-label^="Descargar"]')).toBeNull()
    expect(dialog()?.textContent).toMatch(/Actualizado el .*2026/)
    expect(getTeacherSupportDocuments).toHaveBeenCalledTimes(2)

    fireEvent.click(dialog()!.querySelector<HTMLButtonElement>('[aria-label="Abrir Guía TIC y TAC"]')!)
    await flush()
    expect(viewSupportDocument).toHaveBeenCalledWith("d2")
    expect(window.open).toHaveBeenCalledWith("", "silabos-pdf", expect.stringContaining("popup=yes"))
    expect(tab.location.href).toBe("/visor-pdf?archivo=blob%3Avista")
    expect(dialog()).toBeNull()
  })

  it("un documento sin vista dice por qué y se descarga el original desde su nombre, sin botón «Descargar»", async () => {
    const { toast } = await import("@/lib/toast")
    const saved = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined)
    vi.mocked(getTeacherSupportDocuments).mockResolvedValue({ data: [doc("d1", "Malla", "pendiente"), doc("d2", "Horario", "sin_vista")] })
    vi.mocked(downloadSupportDocument).mockResolvedValue(new Blob(["doc"], { type: "application/msword" }))
    await mountButton()
    await openList()

    expect(dialog()?.textContent).toContain("Preparando vista")
    expect(dialog()?.textContent).toContain("No se pudo preparar la vista")
    expect(dialog()!.querySelector('[aria-label="Abrir Horario"]')).toBeNull()

    expect(screen.queryByRole("button", { name: /Descargar/ })).toBeNull()
    const download = screen.getByText("Horario").closest("button")!
    fireEvent.click(download)
    await flush()
    expect(downloadSupportDocument).toHaveBeenCalledWith("d2")
    expect((saved.mock.contexts.at(-1) as HTMLAnchorElement).download).toBe("Horario.doc")
    expect(viewSupportDocument).not.toHaveBeenCalled()

    fireEvent.click(screen.getByText("Malla").closest("button")!)
    await flush()
    expect(downloadSupportDocument).toHaveBeenLastCalledWith("d1")
    expect(viewSupportDocument).not.toHaveBeenCalled()

    vi.mocked(downloadSupportDocument).mockRejectedValue(new Error("sin red"))
    fireEvent.click(download)
    await flush()
    expect(toast.error).toHaveBeenCalledWith("No se pudo descargar el documento")
  })

  it("si el documento no se puede abrir, cierra la ventana y lo avisa", async () => {
    const { toast } = await import("@/lib/toast")
    vi.mocked(getTeacherSupportDocuments).mockResolvedValue({ data: [doc("d1", "Proyecto de carrera")] })
    const tab = { location: { href: "" }, close: vi.fn(), focus: vi.fn() }
    vi.spyOn(window, "open").mockReturnValue(tab as unknown as Window)
    vi.mocked(viewSupportDocument).mockRejectedValue(new Error("falló"))
    await mountButton()
    await openList()

    fireEvent.click(dialog()!.querySelector<HTMLButtonElement>('[aria-label="Abrir Proyecto de carrera"]')!)
    await flush()
    expect(tab.close).toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalledWith("No se pudo abrir el documento")
  })
})
