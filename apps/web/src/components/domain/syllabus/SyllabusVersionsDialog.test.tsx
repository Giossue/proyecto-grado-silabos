import { fireEvent, screen, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client"
import { getKeptVersion, getSyllabusVersion, getSyllabusVersions, type SyllabusVersion, type SyllabusVersionAnswer } from "@/api/syllabi"
import { KeptVersionDialog, SyllabusVersionsDialog } from "@/components/domain/syllabus/SyllabusVersionsDialog"
import { flush, renderWithProviders } from "@/test/render"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

vi.mock("@/api/syllabi", () => ({ getSyllabusVersions: vi.fn(), getSyllabusVersion: vi.fn(), getKeptVersion: vi.fn() }))

const OWNER = { id: "s1", parallel: "A", period: "2026-2" }
const doc = (text: string): DocumentNode => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] })
const version = (overrides: Partial<SyllabusVersion> = {}): SyllabusVersion => ({ id: "v1", saved_at: "2026-12-20T14:00:00Z", reason: "copia_paralelo", subject: "Redes", parallel: "A", period: "2026-2", ...overrides })
const answer = (key: string, overrides: Partial<SyllabusVersionAnswer> = {}): SyllabusVersionAnswer => ({ key, label: `Pregunta ${key}`, document: doc(`Texto de ${key}`), question: key, same: false, ...overrides })
const detail = (...answers: SyllabusVersionAnswer[]) => ({ version: { ...version(), sections: [{ title: "Datos generales", answers }] } })

const dialog = (): HTMLElement => screen.getByRole("dialog")
const button = (name: string): HTMLElement => within(dialog()).getByRole("button", { name })
const mount = async (onRestore?: (versionId: string, question: string | null) => Promise<boolean>) => {
  const onOpenChange = vi.fn()
  const { unmount } = renderWithProviders(<SyllabusVersionsDialog syllabus={OWNER} open onOpenChange={onOpenChange} onRestore={onRestore} />)
  await flush()
  return { onOpenChange, unmount }
}
const openFirst = async () => {
  fireEvent.click(within(dialog()).getAllByRole("listitem")[0]!.querySelector("button")!)
  await flush()
}

describe("«Versiones anteriores» del sílabo", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getSyllabusVersions).mockResolvedValue({ versions: [version(), version({ id: "v2", reason: "cambio_docente", parallel: "B", period: "2026-1" })] })
    vi.mocked(getSyllabusVersion).mockResolvedValue(detail(answer("tema"), answer("resumen", { same: true }), answer("retirada", { question: null })))
  })

  it("lista cada copia con su fecha y por qué se guardó, y de qué paralelo y periodo es si no es el mismo", async () => {
    await mount()

    const rows = within(dialog()).getAllByRole("listitem").map((row) => row.textContent)
    expect(rows[0]).toMatch(/20 dic 2026.*Antes de copiar otro paralelo$/)
    expect(rows[1]).toMatch(/Al dejar el paralelo · Paralelo B · 2026-1$/)
    expect(getSyllabusVersion).not.toHaveBeenCalled()
  })

  it("al abrir una muestra solo lo distinto a lo actual, y lo que ya no cabe queda para consultar", async () => {
    await mount(vi.fn())
    await openFirst()

    expect(getSyllabusVersion).toHaveBeenCalledWith("s1", "v1")
    expect(dialog().textContent).toContain("Versión del 20 dic 2026")
    expect(dialog().textContent).toContain("Texto de tema")
    expect(dialog().textContent).not.toContain("Texto de resumen")
    expect(dialog().querySelector('[data-version-answer="retirada"]')!.textContent).toContain("Solo para consultar")
    expect(within(dialog()).getAllByRole("button", { name: /^Recuperar Pregunta/ })).toHaveLength(1)
  })

  it("recupera una respuesta y vuelve a comparar sin cerrar la ventana", async () => {
    const onRestore = vi.fn(async () => true)
    const { onOpenChange } = await mount(onRestore)
    await openFirst()
    vi.mocked(getSyllabusVersion).mockResolvedValue(detail(answer("tema", { same: true })))

    fireEvent.click(button("Recuperar Pregunta tema"))
    await flush()
    expect(onRestore).toHaveBeenCalledWith("v1", "tema")
    expect(getSyllabusVersion).toHaveBeenCalledTimes(2)
    expect(dialog().textContent).toContain("No hay diferencias con el contenido actual")
    expect(within(dialog()).queryByRole("button", { name: "Recuperar todo" })).toBeNull()
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it("recupera todo y se cierra; si falla también, para que se vea el motivo en la pantalla", async () => {
    for (const done of [true, false]) {
      const onRestore = vi.fn(async () => done)
      const { onOpenChange, unmount } = await mount(onRestore)
      await openFirst()

      fireEvent.click(button("Recuperar todo"))
      await flush()
      expect(onRestore).toHaveBeenCalledWith("v1", null)
      expect(onOpenChange).toHaveBeenCalledWith(false)
      unmount()
    }
  })

  it("sin permiso para escribir solo se consulta", async () => {
    await mount()
    await openFirst()

    expect(within(dialog()).queryByRole("button", { name: /Recuperar/ })).toBeNull()
    fireEvent.click(button("Volver a la lista"))
    expect(dialog().textContent).toContain("Versiones anteriores")
  })

  it("sin copias lo dice, y si no carga ofrece reintentar", async () => {
    vi.mocked(getSyllabusVersions).mockResolvedValue({ versions: [] })
    const { unmount } = await mount()
    expect(dialog().textContent).toContain("No hay versiones anteriores")
    unmount()

    vi.mocked(getSyllabusVersions).mockRejectedValue(new ApiError("No tiene permiso para hacer esto.", 403))
    await mount()
    expect(dialog().textContent).toContain("No tiene permiso para hacer esto")
    expect(button("Reintentar")).toBeTruthy()
  })
})

describe("lo que escribió en un paralelo que ya no está a su cargo", () => {
  it("se consulta completo, sin botones para recuperar", async () => {
    vi.mocked(getKeptVersion).mockResolvedValue(detail(answer("tema", { question: null }), answer("resumen", { question: null })))
    const onClose = vi.fn()
    renderWithProviders(<KeptVersionDialog version={version({ parallel: "B" })} onClose={onClose} />)
    await flush()

    expect(getKeptVersion).toHaveBeenCalledWith("v1")
    expect(dialog().textContent).toContain("Redes, paralelo B")
    expect(dialog().textContent).toContain("Texto de tema")
    expect(dialog().textContent).toContain("Texto de resumen")
    expect(dialog().textContent).not.toContain("Solo para consultar")
    expect(within(dialog()).queryByRole("button", { name: /Recuperar/ })).toBeNull()
    fireEvent.click(within(dialog()).getAllByRole("button", { name: "Cerrar" })[0]!)
    expect(onClose).toHaveBeenCalled()
  })
})
