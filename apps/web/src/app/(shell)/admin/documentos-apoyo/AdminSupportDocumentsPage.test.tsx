import { QueryClient } from "@tanstack/react-query"
import { fireEvent, screen, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client"
import {
  createSupportDocumentType,
  deleteSupportDocumentType,
  getSupportDocumentTypes,
  updateSupportDocumentType,
  uploadSupportDocument,
  type SupportDocumentType,
} from "@/api/support-documents"
import { toast } from "@/lib/toast"
import { notificationKeys } from "@/queries/notifications"
import { flush, renderWithProviders } from "@/test/render"
import AdminSupportDocumentsPage from "./AdminSupportDocumentsPage"

vi.mock("@/api/support-documents", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/support-documents")>()),
  getSupportDocumentTypes: vi.fn(),
  createSupportDocumentType: vi.fn(),
  updateSupportDocumentType: vi.fn(),
  deleteSupportDocumentType: vi.fn(),
  uploadSupportDocument: vi.fn(),
}))
vi.mock("@/lib/toast", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

const type = (id: string, name: string, over: Partial<SupportDocumentType> = {}): SupportDocumentType => ({ id, name, hint: null, institutional: false, document: null, careers: 0, files: 0, ...over })
const PROJECT = type("t1", "Proyecto de carrera", { hint: "El vigente.", careers: 3, files: 4 })
const RULES = type("t2", "Reglamento", { institutional: true })

const mount = async () => {
  renderWithProviders(<AdminSupportDocumentsPage />)
  await flush()
}
const row = (name: string): HTMLElement => screen.getByText(name, { selector: "label" }).closest("li")!
const field = (id: string) => document.querySelector<HTMLInputElement>(`#support-type-${id}`)!
const write = (id: string, value: string): void => void fireEvent.change(field(id), { target: { value } })
const save = async (): Promise<void> => {
  fireEvent.submit(screen.getByTestId("support-document-type-form"))
  await flush()
}

const openMenu = (name: string): HTMLElement => {
  const trigger = screen.getByRole("button", { name: `Acciones para ${name}` })
  fireEvent.keyDown(trigger, { key: "Enter" })
  return trigger
}
const edit = (name: string): void => {
  openMenu(name)
  fireEvent.click(screen.getByRole("menuitem", { name: "Editar" }))
}

const askRemoval = async (name: string): Promise<HTMLElement> => {
  edit(name)
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Quitar de la lista" }))
  await flush()
  return screen.getByRole("dialog")
}

describe("Documentos de apoyo de Administración", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getSupportDocumentTypes).mockReset().mockResolvedValue({ data: [PROJECT, RULES], careers: 12 })
  })

  it("muestra cada documento, quién lo sube y cuántas carreras ya lo subieron", async () => {
    await mount()

    expect(row("Proyecto de carrera").textContent).toContain("El vigente")
    expect(row("Proyecto de carrera").textContent).toContain("Subido en 3 de 12 carreras y en 1 inactiva")
    expect(row("Proyecto de carrera").querySelector('input[type="file"]')).toBeNull()
    expect(row("Proyecto de carrera").textContent).not.toContain("Requerido")
    expect(row("Reglamento").textContent).toContain("Requerido")
    expect(row("Reglamento").textContent).toContain("Institucional")
    expect(row("Reglamento").querySelector('input[type="file"]')).not.toBeNull()
  })

  it("una barra muestra el avance de las carreras, en verde cuando ya lo subieron todas", async () => {
    vi.mocked(getSupportDocumentTypes).mockResolvedValue({ data: [PROJECT, type("t3", "Guía", { careers: 12, files: 12 }), RULES], careers: 12 })
    await mount()

    const bar = within(row("Proyecto de carrera")).getByRole("progressbar", { name: "Carreras con «Proyecto de carrera»" })
    expect(bar).toHaveAttribute("aria-valuenow", "3")
    expect(bar).toHaveAttribute("aria-valuemax", "12")
    expect(bar).toHaveAttribute("aria-valuetext", "3 de 12 carreras")
    expect(bar.querySelector(".bg-primary")).not.toBeNull()
    expect(within(row("Guía")).getByRole("progressbar").querySelector(".bg-success")).not.toBeNull()
    expect(within(row("Reglamento")).queryByRole("progressbar")).toBeNull()
  })

  it("Administración sube ahí mismo el archivo institucional, uno para todas las carreras", async () => {
    const refreshed = vi.spyOn(QueryClient.prototype, "invalidateQueries")
    vi.mocked(uploadSupportDocument).mockResolvedValue({ message: "Documento subido.", document: { id: "d1", title: "Reglamento", file_name: "reglamento.pdf", size: 1024, stage: "en_cola", uploaded_at: "2026-11-02T15:00:00Z" } })
    await mount()
    const file = new File(["%PDF"], "reglamento.pdf", { type: "application/pdf" })
    fireEvent.change(row("Reglamento").querySelector('input[type="file"]')!, { target: { files: [file] } })
    await flush()

    expect(uploadSupportDocument).toHaveBeenCalledWith("/admin/support-document-types/t2/document", file)
    expect(row("Reglamento").textContent).toContain("reglamento.pdf")
    expect(row("Reglamento").textContent).toContain("En cola")
    expect(refreshed).toHaveBeenCalledWith({ queryKey: notificationKeys.pending() })
  })

  it("agrega un documento con su nombre, su indicación y quién lo sube, sin preguntar si es obligatorio", async () => {
    vi.mocked(createSupportDocumentType).mockResolvedValue({ message: "Documento agregado.", type: { id: "t9" } })
    await mount()
    fireEvent.click(screen.getByRole("button", { name: "Agregar documento" }))
    expect(screen.queryByRole("button", { name: "Quitar de la lista" })).toBeNull()

    await save()
    expect(createSupportDocumentType).not.toHaveBeenCalled()
    expect([field("name"), field("hint")].map((input) => input.getAttribute("aria-invalid"))).toEqual(["true", "true"])

    write("name", "TIC y TAC")
    write("hint", "Las herramientas de cada materia")
    expect(screen.getByRole("tab", { name: "Coordinación" }).getAttribute("aria-selected")).toBe("true")
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Administración" }))
    expect(screen.queryByRole("switch")).toBeNull()
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Coordinación" }))
    await save()

    expect(createSupportDocumentType).toHaveBeenCalledWith({ name: "TIC y TAC", hint: "Las herramientas de cada materia", institutional: false })
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(getSupportDocumentTypes).toHaveBeenCalledTimes(2)
    expect(toast.success).toHaveBeenCalledWith("Documento agregado")
  })

  const STORED = { id: "d9", title: "Reglamento", file_name: "reglamento.pdf", size: 1024, stage: "en_cola", uploaded_at: "2026-11-02T15:00:00Z" } as const
  const PDF = new File(["%PDF"], "reglamento.pdf", { type: "application/pdf" })
  const addInstitutional = async (): Promise<void> => {
    await mount()
    fireEvent.click(screen.getByRole("button", { name: "Agregar documento" }))
    write("name", "Modelo educativo")
    write("hint", "El vigente de la universidad")
    expect(field("file")).toBeNull()
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Administración" }))
    fireEvent.change(field("file"), { target: { files: [PDF] } })
  }

  it("si lo sube Administración, el PDF se elige en la misma ventana y se sube al guardar", async () => {
    vi.mocked(createSupportDocumentType).mockResolvedValue({ message: "Documento agregado.", type: { id: "t9" } })
    vi.mocked(uploadSupportDocument).mockResolvedValue({ message: "Documento subido.", document: STORED })
    await addInstitutional()
    expect(uploadSupportDocument).not.toHaveBeenCalled()
    await save()

    expect(uploadSupportDocument).toHaveBeenCalledWith("/admin/support-document-types/t9/document", PDF)
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("si lo sube Administración, el PDF es obligatorio y su falta sale junto a las demás", async () => {
    await mount()
    fireEvent.click(screen.getByRole("button", { name: "Agregar documento" }))
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Administración" }))
    expect(screen.getByRole("dialog").textContent).not.toContain("opcional")
    await save()
    expect([field("name"), field("hint"), field("file")].map((input) => input.getAttribute("aria-invalid"))).toEqual(["true", "true", "true"])
    expect(screen.getByRole("dialog").textContent).toContain("El archivo PDF es obligatorio")

    write("name", "Modelo educativo")
    write("hint", "El vigente")
    await save()
    expect(createSupportDocumentType).not.toHaveBeenCalled()
    fireEvent.change(field("file"), { target: { files: [PDF] } })
    expect(screen.getByRole("dialog").textContent).not.toContain("El archivo PDF es obligatorio")
  })

  it("si vuelve a elegir Coordinación, el PDF elegido no se sube", async () => {
    vi.mocked(createSupportDocumentType).mockResolvedValue({ message: "Documento agregado.", type: { id: "t9" } })
    await addInstitutional()
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Coordinación" }))
    expect(field("file")).toBeNull()
    await save()

    expect(createSupportDocumentType).toHaveBeenCalledWith(expect.objectContaining({ institutional: false }))
    expect(uploadSupportDocument).not.toHaveBeenCalled()
  })

  it("si el PDF no se sube, lo dice sin cerrar, y al reintentar no agrega el documento dos veces", async () => {
    vi.mocked(createSupportDocumentType).mockResolvedValue({ message: "Documento agregado.", type: { id: "t9" } })
    vi.mocked(updateSupportDocumentType).mockResolvedValue({ message: "Documento actualizado." })
    vi.mocked(uploadSupportDocument).mockRejectedValueOnce(new ApiError("x", 422, { file: ["El PDF está dañado."] })).mockResolvedValue({ message: "Documento subido.", document: STORED })
    await addInstitutional()
    await save()
    expect(screen.getByRole("dialog").textContent).toContain("Los datos se guardaron, pero el PDF no se subió. El PDF está dañado")
    expect(toast.success).not.toHaveBeenCalled()

    await save()
    expect(createSupportDocumentType).toHaveBeenCalledTimes(1)
    expect(updateSupportDocumentType).toHaveBeenCalledWith("t9", expect.objectContaining({ name: "Modelo educativo" }))
    expect(uploadSupportDocument).toHaveBeenCalledTimes(2)
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("al editar uno institucional muestra su archivo y lo conserva si no se actualiza", async () => {
    vi.mocked(getSupportDocumentTypes).mockResolvedValue({ data: [{ ...RULES, hint: "El vigente", document: STORED, files: 1 }], careers: 12 })
    vi.mocked(updateSupportDocumentType).mockResolvedValue({ message: "Documento actualizado." })
    await mount()
    edit("Reglamento")
    expect(screen.getByRole("dialog").textContent).toContain("reglamento.pdf")
    fireEvent.click(screen.getByRole("button", { name: "Actualizar" }))
    fireEvent.change(field("file"), { target: { files: [PDF] } })
    fireEvent.click(screen.getByRole("button", { name: "Conservar el archivo actual" }))
    expect(field("file")).toBeNull()
    await save()

    expect(updateSupportDocumentType).toHaveBeenCalledTimes(1)
    expect(uploadSupportDocument).not.toHaveBeenCalled()
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("al editar uno institucional se puede actualizar su archivo", async () => {
    vi.mocked(getSupportDocumentTypes).mockResolvedValue({ data: [{ ...RULES, hint: "El vigente", document: STORED, files: 1 }], careers: 12 })
    vi.mocked(updateSupportDocumentType).mockResolvedValue({ message: "Documento actualizado." })
    vi.mocked(uploadSupportDocument).mockResolvedValue({ message: "Documento subido.", document: STORED })
    await mount()
    edit("Reglamento")
    fireEvent.click(screen.getByRole("button", { name: "Actualizar" }))
    fireEvent.change(field("file"), { target: { files: [PDF] } })
    await save()

    expect(uploadSupportDocument).toHaveBeenCalledWith("/admin/support-document-types/t2/document", PDF)
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("al editar trae lo guardado, y si ya hay archivos explica por qué no cambia quién lo sube", async () => {
    vi.mocked(updateSupportDocumentType).mockRejectedValueOnce(new ApiError("x", 422, { institutional: ["El documento ya tiene archivos. Para cambiar el responsable, quítelo de la lista y agréguelo de nuevo."] })).mockResolvedValue({ message: "Documento actualizado." })
    await mount()
    edit("Proyecto de carrera")
    expect([field("name").value, field("hint").value]).toEqual(["Proyecto de carrera", "El vigente."])

    fireEvent.mouseDown(screen.getByRole("tab", { name: "Administración" }))
    await save()
    expect(screen.getByRole("dialog").textContent).toContain("El documento ya tiene archivos")

    fireEvent.mouseDown(screen.getByRole("tab", { name: "Coordinación" }))
    write("hint", " ")
    await save()
    expect(updateSupportDocumentType).toHaveBeenCalledTimes(1)
    expect(field("hint").getAttribute("aria-invalid")).toBe("true")
    write("hint", "El aprobado")
    await save()
    expect(updateSupportDocumentType).toHaveBeenLastCalledWith("t1", { name: "Proyecto de carrera", hint: "El aprobado", institutional: false })
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("cada documento tiene un solo menú de tres puntos, y «Editar» va dentro, fuera del recuadro del archivo", async () => {
    const file = { id: "d1", title: "Reglamento", file_name: "reglamento.pdf", size: 1024, stage: "listo", uploaded_at: "2026-11-02T15:00:00Z" } as const
    vi.mocked(getSupportDocumentTypes).mockResolvedValue({ data: [PROJECT, { ...RULES, document: file }], careers: 12 })
    await mount()
    for (const name of ["Proyecto de carrera", "Reglamento"]) expect(row(name).querySelectorAll("[data-table-actions]")).toHaveLength(1)
    expect(row("Reglamento").querySelector('[data-slot="attachment"] [data-table-actions]')).toBeNull()

    openMenu("Reglamento")
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Ver", "Descargar", "Actualizar", "Editar", "Eliminar"])
    fireEvent.click(screen.getByRole("menuitem", { name: "Editar" }))
    expect(field("name").value).toBe("Reglamento")
  })

  it("se quita desde la edición, y avisa de los archivos que se eliminan con él", async () => {
    vi.mocked(deleteSupportDocumentType).mockResolvedValue({ message: "Documento eliminado de la lista." })
    await mount()
    fireEvent.click(within(await askRemoval("Proyecto de carrera")).getByRole("button", { name: "Cancelar" }))
    await flush()
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(deleteSupportDocumentType).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Acciones para Proyecto de carrera" }))

    const dialog = await askRemoval("Proyecto de carrera")
    expect(dialog.textContent).toContain("Quitar «Proyecto de carrera» de la lista")
    expect(dialog.textContent).toContain("También se eliminan los archivos de 4 carreras")

    vi.mocked(getSupportDocumentTypes).mockResolvedValue({ data: [RULES], careers: 12 })
    fireEvent.click(within(dialog).getByRole("button", { name: "Quitar" }))
    await flush()
    expect(deleteSupportDocumentType).toHaveBeenCalledWith("t1")
    expect(screen.queryByText("Proyecto de carrera", { selector: "label" })).toBeNull()
  })

  it("al pedir quitarlo vuelve a contar los archivos, también los de carreras inactivas", async () => {
    vi.mocked(getSupportDocumentTypes).mockResolvedValueOnce({ data: [type("t3", "Guía")], careers: 12 }).mockResolvedValue({ data: [type("t3", "Guía", { files: 1 })], careers: 12 })
    await mount()
    expect(row("Guía").textContent).toContain("Subido en 0 de 12 carreras")
    expect((await askRemoval("Guía")).textContent).toContain("También se eliminan los archivos de 1 carrera")
    expect(row("Guía").textContent).toContain("Subido en 0 de 12 carreras y en 1 inactiva")
  })

  it("mientras carga guarda su sitio, y sin documentos lo dice", async () => {
    vi.mocked(getSupportDocumentTypes).mockResolvedValue({ data: [], careers: 12 })
    renderWithProviders(<AdminSupportDocumentsPage />)
    expect(document.querySelector('[data-tour="page-header"] h1')?.textContent).toBe("Documentos de apoyo")
    expect(screen.getByRole("button", { name: "Agregar documento" })).toBeTruthy()
    expect(document.querySelector('[data-skeleton="support-document-types"]')).not.toBeNull()
    await flush()
    expect(document.body.textContent).toContain("No hay documentos requeridos")
  })
})
