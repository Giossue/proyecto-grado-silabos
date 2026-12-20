import { screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client"
import { DocumentPdf } from "@/components/domain/DocumentPdf"
import { renderWithProviders } from "@/test/render"

vi.mock("@/components/domain/PdfJsViewer", () => ({ PdfJsViewer: ({ title }: { title: string }) => <div>{title}</div> }))

describe("DocumentPdf", () => {
  it("mientras el servidor prepara el PDF avisa que se está preparando y vuelve a preguntar hasta tenerlo", async () => {
    const load = vi.fn().mockRejectedValueOnce(new ApiError("Preparando", 409)).mockResolvedValue(new Blob(["%PDF"]))
    renderWithProviders(<DocumentPdf queryKey={["preparing-pdf"]} load={load} title="Documento listo" />)

    expect(await screen.findByText("Preparando el documento…")).toBeInTheDocument()
    expect(screen.queryByText("No se pudo mostrar el documento")).not.toBeInTheDocument()
    expect(await screen.findByText("Documento listo", undefined, { timeout: 6000 })).toBeInTheDocument()
    expect(load).toHaveBeenCalledTimes(2)
  })

  it("con otro error sigue diciendo que no se pudo mostrar", async () => {
    renderWithProviders(<DocumentPdf queryKey={["failing-pdf"]} load={() => Promise.reject(new ApiError("Error", 500))} title="Documento" />)

    expect(await screen.findByText("No se pudo mostrar el documento")).toBeInTheDocument()
  })
})
