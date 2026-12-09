import { beforeEach, describe, expect, it, vi } from "vitest"
import type { TemplatePayload } from "@/api/template"
import { body } from "@/components/domain/configuration/templateBuilderTesting"
import { mountCard } from "@/components/domain/configuration/templateFormTesting"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

vi.mock("@/api/template")

type Template = NonNullable<TemplatePayload["template"]>
const plain: DocumentNode = { type: "doc", content: [{ type: "paragraph" }] }
const template: Template = {
  id: "t1", name: "Plantilla", description: null, titleBlock: { text: "SÍLABO" },
  sections: [{ id: "s1", key: "uno", title: "Uno", orientation: "portrait", fields: [
    { id: "f1", key: "descripcion", label: "Descripción", quien_llena: "carrera", content: plain, ...({ max_length: 500 } as object) },
  ] }],
}

describe("La plantilla ya no ofrece límite de caracteres", () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it("un campo con un límite antiguo no muestra «Límite de caracteres» ni lo envía al guardar", async () => {
    const { payload } = await mountCard({ template, fieldId: "f1" })
    expect(body().querySelector("[data-field-limit-tool]")).toBeNull()
    expect(body().querySelector('[data-field-limit="f1"]')).toBeNull()
    expect(body().textContent).not.toContain("Límite de caracteres")
    expect(payload().sections[0]!.fields[0]).toEqual({ key: "descripcion", label: "Descripción", quien_llena: "carrera", content: plain })
  })
})
