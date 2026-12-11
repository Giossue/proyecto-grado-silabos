import { fireEvent, render, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client"
import { TemplateDocumentPdf } from "@/components/domain/configuration/TemplateDocumentPdf"
import { createWrapper } from "@/test/render"

const templateApi = vi.hoisted(() => ({ getTemplatePdf: vi.fn(), previewTemplateDocument: vi.fn() }))
vi.mock("@/api/template", () => templateApi)

const open = async (exportDocument?: () => Promise<Blob | null>) => {
  const view = render(<TemplateDocumentPdf templateId="oficial" exportDocument={exportDocument} />, { wrapper: createWrapper() })
  const frame = await waitFor(() => {
    const found = view.container.querySelector("iframe")
    expect(found).not.toBeNull()
    return found!
  })
  return { view, frame }
}

beforeEach(() => {
  vi.clearAllMocks()
  templateApi.getTemplatePdf.mockResolvedValue(new Blob(["guardado"]))
  templateApi.previewTemplateDocument.mockResolvedValue(new Blob(["sin guardar"]))
  URL.createObjectURL = vi.fn(() => "blob:pdf")
  URL.revokeObjectURL = vi.fn()
})

describe("TemplateDocumentPdf", () => {
  it("muestra el PDF del documento guardado, sin la barra del navegador, y lo suelta al salir", async () => {
    const { view, frame } = await open()

    expect(templateApi.getTemplatePdf).toHaveBeenCalledExactlyOnceWith("oficial")
    expect(frame.getAttribute("src")).toBe("blob:pdf#toolbar=0&navpanes=0&view=FitH")
    view.unmount()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:pdf")
  })

  it("en la vista previa muestra lo que aún no se guardó, o lo guardado si la hoja no se abrió", async () => {
    const file = new Blob(["docx"])
    await open(async () => file)
    expect(templateApi.previewTemplateDocument).toHaveBeenCalledExactlyOnceWith("oficial", file)
    expect(templateApi.getTemplatePdf).not.toHaveBeenCalled()

    await open(async () => null)
    expect(templateApi.getTemplatePdf).toHaveBeenCalledOnce()
  })

  it("si el navegador no muestra documentos dentro de la página, ofrece abrirlo aparte", async () => {
    const tab = { focus: vi.fn(), location: { href: "" } } as unknown as Window
    const opened = vi.spyOn(window, "open").mockReturnValue(tab)
    Object.defineProperty(navigator, "pdfViewerEnabled", { value: false, configurable: true })
    const view = render(<TemplateDocumentPdf templateId="oficial" />, { wrapper: createWrapper() })

    fireEvent.click(await view.findByRole("button", { name: "Abrir el documento" }))
    expect(tab.location.href).toBe("blob:pdf")
    expect(view.container.querySelector("iframe")).toBeNull()
    Reflect.deleteProperty(navigator, "pdfViewerEnabled")
    opened.mockRestore()
  })

  it.each([
    [new ApiError("Todavía no hay documento.", 404), "Todavía no hay un documento"],
    [new ApiError("No se pudo preparar la vista previa", 503), "No se pudo mostrar el documento"],
  ])("sin PDF lo dice", async (reason, message) => {
    templateApi.getTemplatePdf.mockRejectedValue(reason)
    const view = render(<TemplateDocumentPdf templateId="oficial" />, { wrapper: createWrapper() })
    await waitFor(() => expect(view.container.textContent).toContain(message))
  })
})
