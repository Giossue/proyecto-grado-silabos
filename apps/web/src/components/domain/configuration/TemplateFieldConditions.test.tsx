import { beforeEach, describe, expect, it, vi } from "vitest"
import type { TemplatePayload } from "@/api/template"
import { chooseInCardMenu, mountForm } from "@/components/domain/configuration/templateFormTesting"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

vi.mock("@/api/template")

type Template = NonNullable<TemplatePayload["template"]>
const yesNo = [{ const: "o1", title: "Sí" }, { const: "o2", title: "No" }]
const question = (attrs: Record<string, unknown> = {}): DocumentNode => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "una", options: yesNo, value: null, ...attrs } as never }] }] })
const plain: DocumentNode = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Técnicas" }] }] }
const template = (first: DocumentNode): Template => ({
  id: "t1", name: "Plantilla", description: null, titleBlock: { text: "SÍLABO" },
  sections: [{ id: "s1", key: "uno", title: "Uno", orientation: "portrait", fields: [
    { id: "f1", key: "pregunta", label: "Pregunta", quien_llena: "carrera", content: first },
    { id: "f2", key: "tecnicas", label: "Técnicas", quien_llena: "carrera", content: plain },
  ] }],
})

describe("Respuestas de una tarjeta duplicada", () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it("un campo duplicado recibe identificadores nuevos en sus respuestas", async () => {
    const { payload } = await mountForm({ template: template(question({ id: "usa_lab" })) })
    await chooseInCardMenu("f1", "Duplicar")

    const ids = payload().sections[0]!.fields.map((field) => (field.content.content?.[0]?.content?.[0]?.attrs as { id?: string } | undefined)?.id)
    expect(ids[0]).toBe("usa_lab")
    expect(ids[1]).toMatch(/^r_[a-z0-9]+$/)
  })

  it("duplicar una pregunta que tiene preguntas debajo pone la copia después de ellas, no en medio", async () => {
    const shown = { id: "f3", key: "cual", label: "Cuál", quien_llena: "carrera" as const, content: plain, show_if: { response: "usa_lab", options: ["o1"] } }
    const base = template(question({ id: "usa_lab" }))
    const { payload } = await mountForm({ template: { ...base, sections: [{ ...base.sections[0]!, fields: [base.sections[0]!.fields[0]!, shown, base.sections[0]!.fields[1]!] }] } })
    await chooseInCardMenu("f1", "Duplicar")

    expect(payload().sections[0]!.fields.map((field) => field.label)).toEqual(["Pregunta", "Cuál", "Pregunta (copia)", "Técnicas"])
    expect(payload().sections[0]!.fields[1]!.show_if).toEqual({ response: "usa_lab", options: ["o1"] })
  })
})
