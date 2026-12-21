import { describe, expect, it, vi } from "vitest"
import { PdfJsViewer } from "@/components/domain/PdfJsViewer"
import { renderWithProviders } from "@/test/render"

describe("PdfJsViewer", () => {
  it("apaga la impresión del visor, para no sacar copias de un sílabo sin aprobar", () => {
    const { container } = renderWithProviders(<PdfJsViewer pdf={new Blob(["%PDF"])} title="Sílabo" loading={null} />)
    const source = container.querySelector("iframe")!.contentWindow!
    const set = vi.fn()
    Object.assign(source, { PDFViewerApplicationOptions: { set } })

    document.dispatchEvent(new CustomEvent("webviewerloaded", { detail: { source } }))

    expect(set).toHaveBeenCalledWith("supportsPrinting", false)
  })
})
