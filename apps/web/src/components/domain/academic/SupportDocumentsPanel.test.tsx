import { act, fireEvent, screen } from "@testing-library/react"
import { useState } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  deleteSupportDocument,
  downloadSupportDocument,
  getCoordinationSupportDocuments,
  getTeacherSupportDocuments,
  updateSupportDocument,
  uploadSupportDocument,
  viewSupportDocument,
  type SupportDocument,
  type SupportDocumentStage,
} from "@/api/support-documents"
import { SupportDocumentsPanel } from "@/components/domain/academic/SupportDocumentsPanel"
import { buttonWithText, keepClosingDialogs } from "@/components/domain/academic/academicTestUtils"
import { flush, renderWithProviders } from "@/test/render"

vi.mock("@/api/support-documents", () => ({
  getCoordinationSupportDocuments: vi.fn(),
  getTeacherSupportDocuments: vi.fn(),
  uploadSupportDocument: vi.fn(),
  updateSupportDocument: vi.fn(),
  deleteSupportDocument: vi.fn(),
  viewSupportDocument: vi.fn(),
  downloadSupportDocument: vi.fn(),
}))

const STAGE_OF_VIEW = { lista: "listo", pendiente: "en_cola", sin_vista: "sin_vista" } as const

const doc = (id: string, title: string, view: SupportDocument["view"] = "lista", stage: SupportDocumentStage = STAGE_OF_VIEW[view]): SupportDocument => ({
  id,
  title,
  view,
  stage,
  size: 2048,
  uploaded_at: "2026-11-02T15:00:00Z",
})

const loading = vi.fn()

function Harness({ mode, uploadOpen = false }: { mode: "coordination" | "teacher"; uploadOpen?: boolean }) {
  const [open, setOpen] = useState(uploadOpen)

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Abrir subida
      </button>
      <button type="button" onClick={() => setOpen(false)}>
        Cerrar subida
      </button>
      <SupportDocumentsPanel manages={mode === "coordination"} uploadOpen={open} onUploadOpenChange={setOpen} onLoadingChange={loading} />
    </>
  )
}

const mountPanel = async (mode: "coordination" | "teacher", uploadOpen = false) => {
  renderWithProviders(<Harness mode={mode} uploadOpen={uploadOpen} />)
  await flush()
}
const chips = (): Array<string | null> => [...document.body.querySelectorAll("tbody td:nth-child(4)")].map((cell) => cell.textContent)
const wait = (ms: number): Promise<void> => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
const dialogs = (): HTMLElement[] => [...document.body.querySelectorAll<HTMLElement>('[role="dialog"]')]

describe("Documentos de apoyo", () => {
  beforeEach(() => {
    loading.mockReset()
    vi.mocked(getCoordinationSupportDocuments).mockResolvedValue({ data: [doc("d1", "Proyecto de carrera"), doc("d2", "TIC TAC", "sin_vista")] })
    vi.mocked(getTeacherSupportDocuments).mockResolvedValue({ data: [doc("d1", "Proyecto de carrera")] })
    URL.createObjectURL = vi.fn(() => "blob:vista")
    URL.revokeObjectURL = vi.fn()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it("«Estado» dice en qué paso va cada documento, gira mientras se trabaja en él y lo explica", async () => {
    vi.mocked(getCoordinationSupportDocuments).mockResolvedValue({
      data: [
        doc("d1", "Guía en Word", "pendiente", "en_cola"),
        doc("d2", "Reglamento en Word", "pendiente", "preparando_vista"),
        doc("d3", "Malla", "lista", "en_cola_lectura"),
        doc("d4", "Proyecto de carrera", "lista", "leyendo"),
        doc("d5", "Resolución", "lista", "listo"),
        doc("d6", "Escaneo", "lista", "sin_lectura"),
        doc("d7", "TIC TAC", "sin_vista", "sin_vista"),
      ],
    })
    await mountPanel("coordination")

    expect(chips()).toEqual(["En cola", "Preparando vista", "En cola", "Leyendo con IA", "Listo", "Sin lectura de IA", "Sin vista previa"])
    expect([...document.body.querySelectorAll("tbody tr")].map((row) => row.querySelector('[data-slot="spinner"]') !== null)).toEqual([false, true, false, true, false, false, false])
    fireEvent.focus(screen.getByRole("button", { name: "Leyendo con IA" }))
    expect((await screen.findByRole("tooltip")).textContent).toContain("Los docentes ya pueden verlo. El asistente lo está leyendo")
    expect(screen.queryByRole("button", { name: "Listo" })).toBeNull()
    fireEvent.click(screen.getByRole("button", { name: "Estado" }))
    expect(chips()).toEqual(["En cola", "En cola", "Leyendo con IA", "Listo", "Preparando vista", "Sin lectura de IA", "Sin vista previa"])
  })

  it("mientras un documento sigue en proceso la lista se actualiza sola, y al terminar deja de preguntar", async () => {
    vi.useFakeTimers()
    const list = vi.mocked(getCoordinationSupportDocuments)
    list.mockReset().mockResolvedValue({ data: [doc("d1", "Proyecto de carrera", "lista", "en_cola_lectura")] })
    renderWithProviders(<Harness mode="coordination" />)
    await wait(0)
    expect(chips()).toEqual(["En cola"])

    list.mockResolvedValue({ data: [doc("d1", "Proyecto de carrera", "lista", "leyendo")] })
    await wait(4000)
    expect(chips()).toEqual(["Leyendo con IA"])

    list.mockResolvedValue({ data: [doc("d1", "Proyecto de carrera")] })
    await wait(4000)
    expect(chips()).toEqual(["Listo"])

    const asked = list.mock.calls.length
    await wait(60_000)
    expect(list.mock.calls.length).toBe(asked)
  })

  it("el docente ve la lista sin subir ni eliminar y abre el documento en una ventana aparte", async () => {
    const tab = { location: { href: "" }, close: vi.fn(), focus: vi.fn() }
    vi.spyOn(window, "open").mockReturnValue(tab as unknown as Window)
    vi.mocked(viewSupportDocument).mockResolvedValue(new Blob(["%PDF-1.4"], { type: "application/pdf" }))
    await mountPanel("teacher")

    expect(document.body.textContent).toContain("Proyecto de carrera")
    expect(document.body.textContent).not.toContain("PDF")
    expect(document.body.querySelector('[aria-label^="Eliminar "]')).toBeNull()
    expect(document.body.querySelector('[data-testid="support-document-form"]')).toBeNull()
    expect(screen.queryAllByRole("switch")).toHaveLength(0)
    expect(getCoordinationSupportDocuments).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole("button", { name: "Proyecto de carrera" }))
    await flush()
    expect(viewSupportDocument).toHaveBeenCalledWith("d1")
    expect(window.open).toHaveBeenCalledWith("", "silabos-pdf", expect.stringContaining("popup=yes"))
    expect(tab.location.href).toBe("/visor-pdf?archivo=blob%3Avista")
    expect(tab.focus).toHaveBeenCalled()
  })

  it("el tamaño y la fecha van en sus propias columnas, y las tres se ordenan al pulsar el encabezado", async () => {
    vi.mocked(getTeacherSupportDocuments).mockResolvedValue({
      data: [
        { ...doc("d1", "Proyecto de carrera"), size: 4096, uploaded_at: "2026-11-02T15:00:00Z" },
        { ...doc("d2", "Reglamento"), size: 1024, uploaded_at: "2026-10-01T15:00:00Z" },
        { ...doc("d3", "Guía"), size: 20480, uploaded_at: "2026-11-20T15:00:00Z" },
      ],
    })
    await mountPanel("teacher")
    const titles = () => [...document.body.querySelectorAll("tbody tr td:first-child button")].map((button) => button.textContent)

    expect(screen.getByRole("columnheader", { name: "Tamaño" })).toBeTruthy()
    expect(screen.getByRole("columnheader", { name: "Subido" })).toBeTruthy()
    expect(document.querySelector("tbody tr td:first-child")!.textContent).not.toContain("4 KB")
    expect(document.querySelector("tbody tr td:nth-child(2)")!.textContent).toBe("4 KB")
    expect(titles()).toEqual(["Proyecto de carrera", "Reglamento", "Guía"])
    fireEvent.click(screen.getByRole("button", { name: "Documento" }))
    expect(titles()).toEqual(["Guía", "Proyecto de carrera", "Reglamento"])
    expect(screen.getByRole("columnheader", { name: "Documento" }).getAttribute("aria-sort")).toBe("ascending")
    fireEvent.click(screen.getByRole("button", { name: "Tamaño" }))
    expect(titles()).toEqual(["Reglamento", "Proyecto de carrera", "Guía"])
    fireEvent.click(screen.getByRole("button", { name: "Subido" }))
    expect(titles()).toEqual(["Reglamento", "Proyecto de carrera", "Guía"])
  })

  it("un documento sin vista previa no se abre al pulsar la fila, y su nombre y «Descargar» bajan el original", async () => {
    const saved = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined)
    vi.mocked(getTeacherSupportDocuments).mockResolvedValue({ data: [doc("d1", "Proyecto de carrera"), doc("d2", "TIC TAC", "sin_vista")] })
    vi.mocked(downloadSupportDocument).mockResolvedValue(new Blob(["docx"], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }))
    await mountPanel("teacher")

    expect(chips()).toEqual(["Listo", "Sin vista previa"])
    expect(document.body.textContent).not.toContain("Excel")
    fireEvent.click(screen.getByText("Sin vista previa").closest("td")!)
    await flush()
    expect(viewSupportDocument).not.toHaveBeenCalled()
    expect(downloadSupportDocument).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole("button", { name: "Descargar TIC TAC" }))
    await flush()
    expect(downloadSupportDocument).toHaveBeenCalledWith("d2")
    expect((saved.mock.contexts.at(-1) as HTMLAnchorElement).download).toBe("TIC TAC.docx")

    fireEvent.click(screen.getByRole("button", { name: "TIC TAC" }))
    await flush()
    expect(downloadSupportDocument).toHaveBeenCalledTimes(2)
    expect(viewSupportDocument).not.toHaveBeenCalled()
    expect(screen.getByRole("button", { name: "Descargar Proyecto de carrera" })).toBeTruthy()
  })

  it("Coordinación sube un documento con el nombre que escribe y Subir queda deshabilitado hasta completar ambos", async () => {
    vi.mocked(uploadSupportDocument).mockResolvedValue({ message: "Documento subido.", document: doc("d3", "Habilidades blandas", "pendiente") })
    await mountPanel("coordination", true)

    const form = document.body.querySelector<HTMLFormElement>('[data-testid="support-document-form"]')!
    const submit = buttonWithText("Subir", form)!
    expect(submit.disabled).toBe(true)

    const file = new File(["contenido"], "habilidades_blandas.docx", { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" })
    fireEvent.change(form.querySelector<HTMLInputElement>("#support-document-file")!, { target: { files: [file] } })
    await flush()

    const title = form.querySelector<HTMLInputElement>("#support-document-title")!
    expect(title.value).toBe("")
    expect(submit.disabled).toBe(true)
    fireEvent.change(title, { target: { value: "Habilidades blandas" } })
    await flush()
    expect(submit.disabled).toBe(false)
    fireEvent.submit(form)
    await flush()

    expect(uploadSupportDocument).toHaveBeenCalledWith("Habilidades blandas", file, null)
    expect(chips()).toEqual(["En cola", "Listo", "Sin vista previa"])
  })

  it("al abrir un documento no aparece un indicador de carga junto al nombre", async () => {
    vi.spyOn(window, "open").mockReturnValue({ location: { href: "" }, close: vi.fn(), focus: vi.fn() } as unknown as Window)
    vi.mocked(viewSupportDocument).mockReturnValue(new Promise(() => {}))
    await mountPanel("teacher")

    fireEvent.click(screen.getByRole("button", { name: "Proyecto de carrera" }))
    await flush()

    expect(viewSupportDocument).toHaveBeenCalledWith("d1")
    expect(document.body.querySelector('[aria-label="Abriendo"]')).toBeNull()
  })

  it("Coordinación actualiza un documento: cambia el nombre y conserva el archivo", async () => {
    vi.mocked(updateSupportDocument).mockResolvedValue({ message: "Documento actualizado." })
    await mountPanel("coordination")

    fireEvent.click(screen.getByRole("button", { name: "Actualizar Proyecto de carrera" }))
    await flush()
    const form = document.body.querySelector<HTMLFormElement>('[data-testid="support-document-edit-form"]')!
    const title = form.querySelector<HTMLInputElement>("#support-document-edit-title")!
    expect(title.value).toBe("Proyecto de carrera")
    fireEvent.change(title, { target: { value: "Proyecto actualizado" } })
    await flush()
    vi.mocked(getCoordinationSupportDocuments).mockResolvedValue({ data: [doc("d1", "Proyecto actualizado")] })
    fireEvent.submit(form)
    await flush()

    expect(updateSupportDocument).toHaveBeenCalledWith("d1", "Proyecto actualizado", null, null)
    expect(viewSupportDocument).not.toHaveBeenCalled()
    expect(document.body.querySelector("tbody")?.textContent).toContain("Proyecto actualizado")
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
  })

  it("al actualizar puede subir otro archivo, y sin nombre no guarda y lo explica", async () => {
    vi.mocked(updateSupportDocument).mockReset().mockResolvedValue({ message: "Documento actualizado." })
    await mountPanel("coordination")
    fireEvent.click(screen.getByRole("button", { name: "Actualizar Proyecto de carrera" }))
    await flush()
    const form = document.body.querySelector<HTMLFormElement>('[data-testid="support-document-edit-form"]')!
    const title = form.querySelector<HTMLInputElement>("#support-document-edit-title")!
    fireEvent.change(title, { target: { value: "  " } })
    fireEvent.submit(form)
    await flush()
    expect(updateSupportDocument).not.toHaveBeenCalled()
    expect(form.textContent).toContain("Escriba el nombre del documento")

    const file = new File(["contenido"], "nuevo.docx", { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" })
    fireEvent.change(form.querySelector<HTMLInputElement>("#support-document-edit-file")!, { target: { files: [file] } })
    fireEvent.change(title, { target: { value: "Proyecto de carrera" } })
    await flush()
    fireEvent.submit(form)
    await flush()
    expect(updateSupportDocument).toHaveBeenCalledWith("d1", "Proyecto de carrera", file, null)
  })

  it("Coordinación elimina un documento tras confirmar", async () => {
    vi.mocked(deleteSupportDocument).mockResolvedValue({ message: "Documento eliminado." })
    await mountPanel("coordination")

    fireEvent.click(screen.getByRole("button", { name: "Eliminar Proyecto de carrera" }))
    await flush()
    expect(viewSupportDocument).not.toHaveBeenCalled()

    fireEvent.click(buttonWithText("Eliminar", screen.getByRole("dialog"))!)
    await flush()

    expect(deleteSupportDocument).toHaveBeenCalledWith("d1", null)
    expect(document.body.querySelector("tbody")?.textContent).not.toContain("Proyecto de carrera")
  })

  it("al eliminar, el modal conserva el nombre del documento mientras se cierra", async () => {
    keepClosingDialogs()
    vi.mocked(deleteSupportDocument).mockResolvedValue({ message: "Documento eliminado." })
    await mountPanel("coordination")

    fireEvent.click(screen.getByRole("button", { name: "Eliminar Proyecto de carrera" }))
    await flush()
    fireEvent.click(buttonWithText("Eliminar", dialogs().find((dialog) => dialog.getAttribute("data-state") === "open")!)!)
    await flush()

    expect(deleteSupportDocument).toHaveBeenCalledWith("d1", null)
    const closing = dialogs().find((dialog) => dialog.getAttribute("data-state") === "closed")!
    expect(closing.textContent).toContain("Eliminar Proyecto de carrera")
  })

  it("el formulario de subida se limpia al volver a abrirlo, no mientras se cierra", async () => {
    keepClosingDialogs()
    await mountPanel("coordination", true)
    const title = (): HTMLInputElement => document.body.querySelector<HTMLInputElement>("#support-document-title")!
    fireEvent.change(title(), { target: { value: "Borrador" } })
    await flush()

    fireEvent.click(screen.getByText("Cerrar subida"))
    await flush()
    expect(title().value).toBe("Borrador")

    fireEvent.click(screen.getByText("Abrir subida"))
    await flush()
    expect(title().value).toBe("")
  })

  it("avisa a la página mientras hace la primera carga", async () => {
    let resolve: (value: { data: SupportDocument[] }) => void = () => {}
    vi.mocked(getTeacherSupportDocuments).mockReturnValue(
      new Promise((done) => {
        resolve = done
      }) as never,
    )
    renderWithProviders(<Harness mode="teacher" />)

    expect(loading.mock.calls.at(-1)).toEqual([true])
    expect(document.body.querySelectorAll('[data-skeleton="table-row"]')).toHaveLength(4)
    expect(document.body.querySelectorAll('[data-skeleton="table-badge"]')).toHaveLength(4)
    expect(document.body.querySelector('[data-skeleton="table-pagination"]')).not.toBeNull()

    resolve({ data: [doc("1", "Reglamento")] })
    await flush()
    expect(loading.mock.calls.at(-1)).toEqual([false])
  })

  it("pulsar en la celda de las acciones, entre los iconos, no abre el documento", async () => {
    await mountPanel("coordination")

    fireEvent.click(screen.getByRole("button", { name: "Eliminar Proyecto de carrera" }).closest("td")!)
    await flush()

    expect(viewSupportDocument).not.toHaveBeenCalled()
  })
})
