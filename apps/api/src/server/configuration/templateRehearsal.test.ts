// @vitest-environment node
import type { TemplateForm } from "@silabos/shared/schemas/templateForm"
import { describe, expect, it } from "vitest"
import { NO_IMPACT, rehearseImpact, type RehearsalStore } from "./templateRehearsal"

const cell = (text: string, align?: string) => ({ type: "tableCell", attrs: { colspan: 1, rowspan: 1, ...(align ? { textAlign: align } : {}) }, content: [{ type: "paragraph", content: [{ type: "text", text }] }] })
const answer = (align?: string) => ({ type: "tableCell", attrs: { colspan: 1, rowspan: 1, ...(align ? { textAlign: align } : {}) }, content: [{ type: "paragraph", content: [{ type: "response", attrs: { id: "nombre", kind: "texto", options: [], value: null } }] }] })
const formWith = (fixed: unknown, filled: unknown): TemplateForm =>
  ({ secciones: [{ clave: "datos", titulo: "Datos", ia_puede_leer: true, preguntas: [{ clave: "unidades", nombre: "Unidades", tipo: "tabla", obligatoria: true, ajustes: { cuadricula: { type: "table", content: [{ type: "tableRow", content: [fixed, filled] }] } } }] }] }) as TemplateForm

const storeWith = (current: TemplateForm): RehearsalStore => ({
  pausedProcess: async () => "5c5c5c5c-0000-4000-8000-000000000001",
  rehearse: async (work) =>
    work({
      syllabi: async () => [{ id: "5a5a5a5a-0000-4000-8000-000000000001", state: "borrador", subjectId: "5b5b5b5b-0000-4000-8000-000000000001", career: "Software" }],
      templateForm: async () => current,
      storedAnswers: async () => ({ unidades: { nombre: "Redes" } }),
    }),
})

describe("the syllabi a change of the form touches", () => {
  it("are none when only the alignment of the table cells changes", async () => {
    const current = formWith(cell("Unidad", "center"), answer())

    expect(await rehearseImpact(storeWith(current), formWith(cell("Unidad"), answer("justify")))).toEqual(NO_IMPACT)
  })

  it("are still counted when the text of a cell changes", async () => {
    const current = formWith(cell("Unidad", "center"), answer())

    expect(await rehearseImpact(storeWith(current), formWith(cell("Tema", "center"), answer()))).toMatchObject({ affected: true, in_progress: 1 })
  })
})
