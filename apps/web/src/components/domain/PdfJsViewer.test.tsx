import { fireEvent, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { PdfJsViewer } from "@/components/domain/PdfJsViewer"
import { renderWithProviders } from "@/test/render"

const DAMAGED = "No se puede abrir el documento: el archivo está dañado o incompleto"

const openViewer = (open: () => Promise<void>) => {
  const { container } = renderWithProviders(<PdfJsViewer pdf={new Blob(["%PDF"])} title="Sílabo" loading={<p>Cargando</p>} />)
  const frame = container.querySelector("iframe")!
  const faces: Array<{ family: string; source: string }> = []
  const target = frame.contentWindow! as Window & Record<string, unknown>
  target.document.open()
  target.document.write("<!doctype html><html><head></head><body></body></html>")
  target.FontFace = class {
    constructor(family: string, source: string) {
      faces.push({ family, source })
    }
  }
  Object.defineProperty(target.document, "fonts", { configurable: true, value: { add: vi.fn() } })
  target.PDFViewerApplication = {
    initializedPromise: Promise.resolve(),
    open,
    pdfDocument: null,
    pdfViewer: { pagesCount: 0, getPageView: () => undefined },
    eventBus: { on: vi.fn(), dispatch: vi.fn() },
  }
  fireEvent.load(frame)
  return { container, faces }
}

describe("PdfJsViewer", () => {
  it("apaga la impresión del visor, para no sacar copias de un sílabo sin aprobar", () => {
    const { container } = renderWithProviders(<PdfJsViewer pdf={new Blob(["%PDF"])} title="Sílabo" loading={null} />)
    const source = container.querySelector("iframe")!.contentWindow!
    const set = vi.fn()
    Object.assign(source, { PDFViewerApplicationOptions: { set } })

    document.dispatchEvent(new CustomEvent("webviewerloaded", { detail: { source } }))

    expect(set).toHaveBeenCalledWith("supportsPrinting", false)
  })

  it("dice que el archivo está dañado cuando PDF.js no puede abrirlo, en lugar de una pantalla vacía", async () => {
    const { container } = openViewer(() => Promise.reject(Object.assign(new Error("Invalid PDF structure."), { name: "InvalidPDFException" })))

    expect(await screen.findByRole("alert")).toHaveTextContent(DAMAGED)
    expect(container.querySelector("iframe")).toBeNull()
    expect(screen.queryByText("Cargando")).not.toBeInTheDocument()
  })

  it("si lo que falla es PDF.js y no el archivo, lo abre el visor del navegador", async () => {
    const createObjectURL = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:documento")
    const { container } = openViewer(() => Promise.reject(new Error("toHex is not a function")))

    await waitFor(() => expect(container.querySelector("[data-document-pdf]")).not.toBeNull())
    expect(screen.queryByText(DAMAGED)).not.toBeInTheDocument()
    createObjectURL.mockRestore()
  })
})

describe("PdfJsViewer: la letra del sistema dentro del visor", () => {
  const rule = (source: string) => {
    const face = Object.create(FontFaceRule.prototype) as { style: unknown }
    face.style = { getPropertyValue: (name: string) => ({ "font-family": '"Letra UEB"', src: source })[name] ?? "" }
    return face
  }
  class FontFaceRule {}
  const sheets = vi.fn()

  beforeEach(() => {
    vi.stubGlobal("CSSFontFaceRule", FontFaceRule)
    vi.spyOn(document, "styleSheets", "get").mockImplementation(sheets)
    document.body.style.fontFamily = '"Letra UEB", sans-serif'
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    document.body.style.fontFamily = ""
  })

  it("busca cada archivo desde su hoja de estilos y no desde la página del visor", async () => {
    sheets.mockReturnValue([
      { href: "https://silabos.test/_next/static/css/app.css", cssRules: [rule('url("../media/letra.woff2") format("woff2"), url(../media/letra.woff) format("woff"), local("Arial")')] },
      { href: null, cssRules: [rule("url(/fija.woff2)"), rule("url('data:font/woff2;base64,AA==')")] },
    ])
    const { faces } = openViewer(async () => undefined)

    await waitFor(() => expect(faces).toHaveLength(3))
    expect(faces.map(({ source }) => source)).toEqual([
      'url("https://silabos.test/_next/static/media/letra.woff2") format("woff2"), url("https://silabos.test/_next/static/media/letra.woff") format("woff"), local("Arial")',
      `url("${new URL("/fija.woff2", document.baseURI).href}")`,
      'url("data:font/woff2;base64,AA==")',
    ])
  })
})
