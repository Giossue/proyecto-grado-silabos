// @vitest-environment node
import { describe, expect, it } from "vitest"
import { templateFormSchema } from "@silabos/shared/schemas/templateForm"
import { formTemplate } from "../configuration/formTemplate"
import { officialDefinition } from "../configuration/officialTemplate"
import type { TemplateFormStore } from "../configuration/templateFormStore"
import { saveTemplateFormOf } from "../configuration/templateFormRoutes"
import { bankImpact, lostTargets, OPTION_BANK_LOSES, type BankUse } from "./optionBankImpact"

const question = (clave: string, nombre: string, tipo: string) => ({ clave, nombre, tipo, obligatoria: false })
const formOf = (...preguntas: ReturnType<typeof question>[]) => templateFormSchema.parse({ secciones: [{ clave: "perfil", titulo: "5. Perfil", preguntas }] })

const CURRENT = formOf(question("habilidades", "Habilidades blandas", "parrafo"), question("metodologia", "Metodología", "parrafo"), question("valores", "Valores", "corta"))
const TEMPLATE = formTemplate({ id: "t-1", modifiedAt: null, definition: officialDefinition() }, CURRENT)

const USES: BankUse[] = [
  { group: "g1", careerId: "software", target: "habilidades" },
  { group: "g2", careerId: "software", target: "habilidades" },
  { group: "g3", careerId: "redes", target: "habilidades" },
  { group: "g3", careerId: "redes", target: "metodologia" },
]

function harness() {
  const saved: unknown[] = []
  const asked: string[][] = []
  const forms: TemplateFormStore = {
    parts: async () => null,
    transaction: (work) => work({ lockedTemplate: async () => ({ formulario: null, documento: null }), saveForm: async (_id: string, form: unknown) => (saved.push(form), form) } as never),
  }
  const deps = {
    forms,
    templateLocked: async () => false,
    bankUses: async (targets: readonly string[]) => (asked.push([...targets]), USES.filter((use) => targets.includes(use.target))),
  }
  return { saved, asked, deps }
}

const put = (body: unknown) => new Request("http://localhost/api/v1/admin/template/t-1/form", { method: "PUT", body: JSON.stringify(body) })

describe("what a template change takes away from the option bank", () => {
  it("lists, per removed field, how many groups and careers use it", () => {
    const before = [
      { id: "habilidades", label: "Habilidades blandas", group: "5. Perfil" },
      { id: "metodologia", label: "Metodología", group: "5. Perfil" },
      { id: "valores", label: "Valores", group: "5. Perfil" },
    ]
    const lost = lostTargets(before, [before[1]!])

    expect(lost.map((target) => target.id)).toEqual(["habilidades", "valores"])
    expect(bankImpact(lost, USES)).toEqual([{ field: "Habilidades blandas (5. Perfil)", groups: 3, careers: 2 }])
  })
})

describe("saving the form while the bank uses its fields", () => {
  it("does not save and answers 409 when a used field is removed or stops being written", async () => {
    const { saved, asked, deps } = harness()
    const next = formOf(question("habilidades", "Habilidades blandas", "numero"), question("valores", "Valores", "corta"))

    const response = await saveTemplateFormOf(put({ formulario: next }), TEMPLATE, deps)

    expect(response.status).toBe(409)
    expect(await response.json()).toEqual({
      message: OPTION_BANK_LOSES,
      option_bank: [
        { field: "Habilidades blandas (5. Perfil)", groups: 3, careers: 2 },
        { field: "Metodología (5. Perfil)", groups: 1, careers: 1 },
      ],
    })
    expect(asked).toEqual([["habilidades", "metodologia"]])
    expect(saved).toEqual([])
  })

  it("saves once the change is confirmed", async () => {
    const { saved, deps } = harness()
    const next = formOf(question("valores", "Valores", "corta"))

    const response = await saveTemplateFormOf(put({ formulario: next, confirm_option_bank: true }), TEMPLATE, deps)

    expect(response.status).toBe(200)
    expect(saved).toHaveLength(1)
  })

  it("saves without asking when the removed fields are not in the bank, or nothing is removed", async () => {
    const { saved, deps } = harness()

    expect((await saveTemplateFormOf(put({ formulario: formOf(question("habilidades", "Habilidades blandas", "parrafo"), question("metodologia", "Metodología", "parrafo")) }), TEMPLATE, deps)).status).toBe(200)
    expect((await saveTemplateFormOf(put({ formulario: CURRENT }), TEMPLATE, deps)).status).toBe(200)
    expect(saved).toHaveLength(2)
  })
})
