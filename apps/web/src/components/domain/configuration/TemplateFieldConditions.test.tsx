import { beforeEach, describe, expect, it, vi } from "vitest"
import type { TemplatePayload } from "@/api/template"
import { card, cardButton, mountForm, pick } from "@/components/domain/configuration/templateFormTesting"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

vi.mock("@/api/template")

type Template = NonNullable<TemplatePayload["template"]>
const yesNo = [{ const: "o1", title: "Sí" }, { const: "o2", title: "No" }]
const question = (attrs: Record<string, unknown> = {}): DocumentNode => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "¿Usa laboratorio? " }, { type: "response", attrs: { kind: "una", options: yesNo, value: null, ...attrs } as never }] }] })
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
    await pick(card("f1"))
    await pick(cardButton(card("f1"), "Duplicar")!)

    const ids = payload().sections[0]!.fields.map((field) => (field.content.content?.[0]?.content?.[1]?.attrs as { id?: string } | undefined)?.id)
    expect(ids[0]).toBe("usa_lab")
    expect(ids[1]).toMatch(/^r_[a-z0-9]+$/)
  })
})
