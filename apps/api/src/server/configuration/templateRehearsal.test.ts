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

  it("are none when the fixed text of a cell changes: no answer is touched", async () => {
    const current = formWith(cell("Unidad", "center"), answer())

    expect(await rehearseImpact(storeWith(current), formWith(cell("Tema", "center"), answer()))).toEqual(NO_IMPACT)
  })
})

const question = (clave: string, rest: Record<string, unknown> = {}) => ({ clave, nombre: clave, tipo: "corta", obligatoria: true, ...rest })
const simple = (...preguntas: unknown[]) => ({ secciones: [{ clave: "datos", titulo: "Datos", preguntas }] }) as TemplateForm
const SYLLABI = [
  { id: "5a5a5a5a-0000-4000-8000-000000000011", state: "borrador", career: "Software" },
  { id: "5a5a5a5a-0000-4000-8000-000000000012", state: "aprobado", career: "Redes" },
  { id: "5a5a5a5a-0000-4000-8000-000000000013", state: "sin_iniciar", career: "Redes" },
]
const ANSWERS: Record<string, Record<string, unknown>> = {
  [SYLLABI[0]!.id]: { tema: "Redes", nivel: "1" },
  [SYLLABI[1]!.id]: { tema: "Bases", nivel: "2" },
  [SYLLABI[2]!.id]: {},
}

const storeOf = (saved: unknown, systemData?: (id: string) => Promise<Record<string, string>>): RehearsalStore => ({
  pausedProcess: async () => "5c5c5c5c-0000-4000-8000-000000000001",
  rehearse: async (work) => work({ syllabi: async () => SYLLABI, templateForm: async () => saved, storedAnswers: async (id) => ANSWERS[id]!, ...(systemData ? { systemData } : {}) }),
})

describe("el aviso previo de un cambio del formulario", () => {
  it("cuenta los que pierden respuestas y los enviados que vuelven a borrador, con todos los sílabos del proceso", async () => {
    expect(await rehearseImpact(storeOf(simple(question("tema"), question("nivel"))), simple(question("nivel")))).toEqual({
      affected: true,
      counted: true,
      in_progress: 3,
      keep: 1,
      lose: 2,
      back_to_draft: 1,
      careers: [
        { name: "Redes", in_progress: 2, keep: 1, lose: 1, back_to_draft: 1 },
        { name: "Software", in_progress: 1, keep: 0, lose: 1, back_to_draft: 0 },
      ],
    })
  })

  it("no depende del formulario guardado: uno roto no vacía el aviso", async () => {
    expect(await rehearseImpact(storeOf({ secciones: "rota" }), simple(question("nivel")))).toMatchObject({ affected: true, lose: 2 })
    expect(await rehearseImpact(storeOf({ secciones: "rota" }), simple(question("tema"), question("nivel")))).toEqual(NO_IMPACT)
  })

  it("lee los datos del sistema de los enviados cuando el formulario los usa", async () => {
    const asked: string[] = []
    const rule = question("hay_laboratorio", { tipo: "opciones", ajustes: { opciones: ["Sí", "No"], segun: { dato: "horas_laboratorio", regla: "mayor", valor: "0" } } })
    const next = simple(question("tema"), question("nivel"), rule, question("practicas", { mostrar_si: { pregunta: "hay_laboratorio", opciones: ["Sí"] } }))
    const data = async (id: string) => (asked.push(id), { horas_laboratorio: "2" })

    expect(await rehearseImpact(storeOf(next, data), next)).toMatchObject({ affected: true, lose: 0, back_to_draft: 1 })
    expect(asked).toEqual([SYLLABI[1]!.id])
  })
})
