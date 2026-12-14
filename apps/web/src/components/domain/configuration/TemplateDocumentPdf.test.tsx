import { fireEvent, render, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client"
import { TemplateDocumentPdf, templateCasesKey, templateExampleKey, templatePdfKey } from "@/components/domain/configuration/TemplateDocumentPdf"
import { createWrapper } from "@/test/render"

const templateApi = vi.hoisted(() => ({ getTemplatePdf: vi.fn(), getTemplateExamplePdf: vi.fn() }))
vi.mock("@/api/template", () => templateApi)

const open = async () => {
  const view = render(<TemplateDocumentPdf templateId="oficial" />, { wrapper: createWrapper() })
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
  templateApi.getTemplateExamplePdf.mockResolvedValue(new Blob(["ejemplo"]))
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

  it("con ejemplo pide al servidor el documento relleno con los casos elegidos, y no el guardado", async () => {
    const view = render(<TemplateDocumentPdf templateId="oficial" example cases={{ practicas: "No" }} />, { wrapper: createWrapper() })

    await waitFor(() => expect(view.container.querySelector("iframe")).not.toBeNull())
    expect(templateApi.getTemplateExamplePdf).toHaveBeenCalledExactlyOnceWith("oficial", { practicas: "No" })
    expect(templateApi.getTemplatePdf).not.toHaveBeenCalled()
    expect(view.container.querySelector("iframe")?.getAttribute("title")).toBe("Documento de la plantilla con ejemplo")
  })

  it("cambiar un caso pide otro PDF; volver a uno ya visto no lo pide de nuevo", async () => {
    const wrapper = createWrapper()
    const view = render(<TemplateDocumentPdf templateId="oficial" example cases={{ practicas: "Sí" }} />, { wrapper })
    await waitFor(() => expect(view.container.querySelector("iframe")).not.toBeNull())

    view.rerender(<TemplateDocumentPdf templateId="oficial" example cases={{ practicas: "No" }} />)
    await waitFor(() => expect(templateApi.getTemplateExamplePdf).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(view.container.querySelector("iframe")).not.toBeNull())
    view.rerender(<TemplateDocumentPdf templateId="oficial" example cases={{ practicas: "Sí" }} />)
    await waitFor(() => expect(view.container.querySelector("iframe")).not.toBeNull())

    expect(templateApi.getTemplateExamplePdf.mock.calls).toEqual([["oficial", { practicas: "Sí" }], ["oficial", { practicas: "No" }]])
  })

  it("sin datos pide solo el documento guardado, aunque haya casos, y sin ejemplo sigue igual", async () => {
    const view = render(<TemplateDocumentPdf templateId="oficial" cases={{ practicas: "No" }} />, { wrapper: createWrapper() })

    await waitFor(() => expect(view.container.querySelector("iframe")).not.toBeNull())
    expect(templateApi.getTemplatePdf).toHaveBeenCalledExactlyOnceWith("oficial")
    expect(templateApi.getTemplateExamplePdf).not.toHaveBeenCalled()
  })

  it("las claves del ejemplo y de los casos cuelgan de la del PDF guardado, para que guardar las suelte todas, y no dependen del orden", () => {
    const prefix = templatePdfKey("oficial")

    expect(templateExampleKey("oficial", { b: "2", a: "1" }).slice(0, 3)).toEqual(prefix)
    expect(templateCasesKey("oficial").slice(0, 3)).toEqual(prefix)
    expect(templateExampleKey("oficial", { b: "2", a: "1" })).toEqual(templateExampleKey("oficial", { a: "1", b: "2" }))
    expect(templateExampleKey("oficial", { a: "1" })).not.toEqual(templateExampleKey("oficial", { a: "2" }))
    expect(templateExampleKey("oficial", {})).not.toEqual(prefix)
  })
})
