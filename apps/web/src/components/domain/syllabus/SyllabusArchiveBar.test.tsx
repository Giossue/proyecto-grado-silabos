import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client"
import { downloadSyllabusArchive } from "@/api/documents"
import { SelectionToggle } from "@/components/domain/SelectionToggle"
import { SyllabusArchiveBar } from "@/components/domain/syllabus/SyllabusArchiveBar"
import { useSelection } from "@/composables/useSelection"
import { saveFile } from "@/lib/saveFile"
import { toast } from "@/lib/toast"

vi.mock("@/api/documents", () => ({ downloadSyllabusArchive: vi.fn() }))
vi.mock("@/lib/saveFile", () => ({ saveFile: vi.fn() }))
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() } }))

const file = new Blob(["zip"])

function Harness({ total = 3 }: { total?: number }) {
  const selection = useSelection()
  return (
    <>
      <SelectionToggle active={selection.active} onChange={selection.setActive} />
      <button type="button" onClick={() => selection.toggle("s2")}>
        marcar
      </button>
      <SyllabusArchiveBar selection={selection} approved={{ total, ids: ["s1", "s2", "s3"] }} />
    </>
  )
}

const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }))
const bar = () => screen.queryByRole("region", { name: "Descarga de sílabos aprobados" })

describe("SyllabusArchiveBar", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(downloadSyllabusArchive).mockResolvedValue({ file, omitted: 0 })
  })

  it("sale solo al seleccionar; sin marcar nada descarga todos y vuelve a la lista normal", async () => {
    render(<Harness />)
    expect(bar()).toBeNull()
    press("Seleccionar")
    expect(bar()!.getAttribute("data-slot")).not.toBe("card")
    expect(screen.getByRole("button", { name: "Descargar todos (3)" }).getAttribute("data-variant")).toBe("outline")
    press("Descargar todos (3)")
    await waitFor(() => expect(saveFile).toHaveBeenCalledWith(file, "Sílabos aprobados.zip"))
    expect(downloadSyllabusArchive).toHaveBeenCalledWith(["s1", "s2", "s3"])
    expect(toast.success).toHaveBeenCalledWith("Se descargaron 3 sílabos")
    await waitFor(() => expect(bar()).toBeNull())
  })

  it("con algunos marcados descarga solo esos", async () => {
    render(<Harness />)
    press("Seleccionar")
    press("marcar")
    expect(bar()!.textContent).toBe("1 sílabo seleccionadoDescargar (1)")
    press("Descargar (1)")
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Se descargó 1 sílabo"))
    expect(downloadSyllabusArchive).toHaveBeenCalledWith(["s2"])
  })

  it("dice cuántos quedaron fuera por no tener el PDF listo", async () => {
    vi.mocked(downloadSyllabusArchive).mockResolvedValue({ file, omitted: 2 })
    render(<Harness />)
    press("Seleccionar")
    press(/^Descargar todos/)
    await waitFor(() => expect(toast.warning).toHaveBeenCalledWith("Se descargó 1 sílabo. 2 no tienen el PDF listo todavía"))
  })

  it("con más de 200 pide filtrar o marcar, sin descargar una parte en silencio", () => {
    render(<Harness total={201} />)
    press("Seleccionar")
    press("Descargar todos (201)")
    expect(downloadSyllabusArchive).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalledWith("Se pueden descargar hasta 200 sílabos a la vez. Use los filtros o marque los que necesita")
  })

  it("si falla lo explica y conserva lo marcado", async () => {
    vi.mocked(downloadSyllabusArchive).mockRejectedValue(new ApiError("Too Many Attempts.", 429))
    render(<Harness />)
    press("Seleccionar")
    press("marcar")
    press("Descargar (1)")
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Ya hizo varias descargas seguidas. Espere un minuto e inténtelo de nuevo"))
    expect(bar()!.textContent).toContain("1 sílabo seleccionado")
  })
})
