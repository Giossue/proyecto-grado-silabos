import { fireEvent, screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { fillBulkField, getBulkFields } from "@/api/ficha-bulk"
import { BulkFieldDialog } from "@/components/domain/academic/BulkFieldDialog"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { flush, renderWithProviders } from "@/test/render"

vi.mock("@/api/ficha-bulk", () => ({ getBulkFields: vi.fn(), fillBulkField: vi.fn() }))
vi.mock("@/components/ui/select", async () => (await import("@/components/domain/academic/curriculum/curriculumTestUtils")).selectStub)

const cell = (type: string, text: string, attrs: Record<string, unknown> = {}): DocumentNode => ({ type, attrs: { colspan: 1, rowspan: 1, ...attrs }, content: [{ type: "paragraph", ...(text ? { content: [{ type: "text", text }] } : {}) }] })
const level: DocumentNode = {
  type: "doc",
  content: [{ type: "table", content: [
    { type: "tableRow", content: [cell("tableHeader", "Resultados de la asignatura", { rowspan: 2 }), cell("tableHeader", "Nivel de contribución", { colspan: 3 }), cell("tableHeader", "Aporte al perfil", { rowspan: 2 })] },
    { type: "tableRow", content: [cell("tableHeader", "ALTA (A)"), cell("tableHeader", "MEDIA (M)"), cell("tableHeader", "BAJA (B)")] },
    { type: "tableRow", content: ["", "", "", "", ""].map((text) => cell("tableCell", text)) },
  ] }],
}

describe("«Llenar un campo» con una tabla de la plantilla", () => {
  it("la llena como formulario fuera del editor, con el nivel elegido por fila en el punto 9", async () => {
    vi.mocked(getBulkFields).mockResolvedValue({
      fields: [{ id: "f9", key: "contribucion_perfil", label: "Perfil de egreso", section: "Perfil", quien_llena: "carrera", content: level, template: level, filled_subjects: [] }],
      lock_reason: null,
    } as never)
    vi.mocked(fillBulkField).mockResolvedValue({ message: "Campo llenado.", applied: 1 })
    renderWithProviders(<BulkFieldDialog open onOpenChange={vi.fn()} subjects={[{ id: "s1", name: "Álgebra", code: "SW-2" }]} onApplied={vi.fn()} />)
    await flush()
    fireEvent.click(document.body.querySelector('[data-value="f9"]')!)
    await vi.waitFor(() => expect(screen.getByRole("radiogroup", { name: "Fila 1" })).toBeTruthy())
    await flush()

    expect(document.body.querySelector(".free-text-editor")).toBeNull()
    fireEvent.click(within(screen.getByRole("radiogroup", { name: "Fila 1" })).getByRole("radio", { name: "MEDIA (M)" }))
    await flush()
    fireEvent.click(document.body.querySelector('button[type="submit"]')!)
    await flush()

    const sent = JSON.stringify(vi.mocked(fillBulkField).mock.calls.at(-1))
    expect(sent).toContain('"text":"X"')
  })
})
