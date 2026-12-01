import { fireEvent, screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { fillBulkField, getBulkFields } from "@/api/ficha-bulk"
import { BulkFieldDialog } from "@/components/domain/academic/BulkFieldDialog"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import type { BlockDefinition, TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import definition from "@silabos/shared/test/fixtures/template-definition.json"
import { flush, renderWithProviders } from "@/test/render"

vi.mock("@/api/ficha-bulk", () => ({ getBulkFields: vi.fn(), fillBulkField: vi.fn() }))
vi.mock("@/components/ui/select", async () => (await import("@/components/domain/academic/curriculum/curriculumTestUtils")).selectStub)

const text = (title: string) => ({ type: "string", title, maxLength: 1000, multiline: true })
const contribution = {
  label: "Relación con el perfil de egreso",
  props: {},
  value: {
    filas: {
      type: "array",
      title: "resultado",
      minItems: 1,
      maxItems: 100,
      initial: 1,
      items: {
        type: "object",
        properties: {
          resultado: text("Resultados de aprendizaje de la asignatura"),
          nivel: { type: "string", title: "Nivel de contribución", oneOf: [{ const: "alta", title: "ALTA (A)" }, { const: "media", title: "MEDIA (M)" }, { const: "baja", title: "BAJA (B)" }] },
          perfil: text("Resultados de aprendizaje que aportan al perfil de egreso de la carrera"),
        },
      },
    },
  },
  rules: [],
  layout: [],
} as unknown as BlockDefinition
const level: DocumentNode = { type: "doc", content: [{ type: "documentBlock", attrs: { kind: "contribucion_perfil", props: {}, value: { filas: [{ resultado: "", nivel: null, perfil: "" }] } } }] }

describe("«Llenar un campo» con una tabla repetible de la plantilla", () => {
  it("llena el punto 9 como formulario fuera del editor, con el nivel elegido por fila", async () => {
    const official = definition as unknown as TemplateDefinitionPayload
    setTemplateRuntime({ ...official, blocks: { ...official.blocks, contribucion_perfil: contribution } }, {})
    vi.mocked(getBulkFields).mockResolvedValue({
      fields: [{ id: "f9", key: "contribucion_perfil", label: "Perfil de egreso", section: "Perfil", quien_llena: "carrera", content: level, template: level, filled_subjects: [] }],
      lock_reason: null,
    } as never)
    vi.mocked(fillBulkField).mockResolvedValue({ message: "Campo llenado.", applied: 1 })
    renderWithProviders(<BulkFieldDialog open onOpenChange={vi.fn()} subjects={[{ id: "s1", name: "Álgebra", code: "SW-2" }]} onApplied={vi.fn()} />)
    await flush()
    fireEvent.click(document.body.querySelector('[data-value="f9"]')!)
    const group = { name: "Nivel de contribución, resultado 1" }
    await vi.waitFor(() => expect(screen.getByRole("radiogroup", group)).toBeTruthy())
    await flush()

    expect(document.body.querySelector(".free-text-editor")).toBeNull()
    fireEvent.change(screen.getByRole("textbox", { name: "Resultados de aprendizaje de la asignatura, resultado 1" }), { target: { value: "Analiza datos" } })
    fireEvent.click(within(screen.getByRole("radiogroup", group)).getByRole("radio", { name: "MEDIA (M)" }))
    await flush()
    fireEvent.click(document.body.querySelector('button[type="submit"]')!)
    await flush()

    const sent = JSON.stringify(vi.mocked(fillBulkField).mock.calls.at(-1))
    expect(sent).toContain('"filas":[{"resultado":"Analiza datos","nivel":"media","perfil":""}]')
  })
})
