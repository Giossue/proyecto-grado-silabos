import { beforeEach, describe, expect, it, vi } from "vitest"
import type { TemplatePayload } from "@/api/template"
import { chooseInCardMenu, mountCard, openCardMenu } from "@/components/domain/configuration/templateFormTesting"
import { emptyResponse } from "@silabos/shared/lib/responseKinds"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

vi.mock("@/api/template")

type Template = NonNullable<TemplatePayload["template"]>
const plain: DocumentNode = { type: "doc", content: [{ type: "paragraph", content: [emptyResponse("texto")] }] }
const template: Template = {
  id: "t1", name: "Plantilla", description: null, titleBlock: { text: "SÍLABO" },
  sections: [{ id: "s1", key: "uno", title: "Uno", orientation: "portrait", fields: [
    { id: "f1", key: "descripcion", label: "Descripción", quien_llena: "carrera", content: plain, ...({ max_length: 80 } as object) },
    { id: "f2", key: "conducta", label: "Conducta", quien_llena: "carrera", teacher_only: true, content: plain },
  ] }],
}

describe("«El docente puede modificarlo» en la tarjeta", () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it("va en el menú de ajustes, marcado en un campo que llena el docente, también el que antes llenaba Coordinación", async () => {
    const { payload } = await mountCard({ template, fieldId: "f1" })
    const item = (await openCardMenu("f1")).querySelector<HTMLElement>("[data-teacher-edits]")!
    expect(payload().teacher_fields).toEqual(["descripcion", "conducta"])
    expect(item.getAttribute("role")).toBe("menuitemcheckbox")
    expect(item.getAttribute("aria-checked")).toBe("true")
    expect(item.textContent).toBe("El docente puede modificarlo")
    expect(payload().sections[0]!.fields[0]).toEqual({ key: "descripcion", label: "Descripción", quien_llena: "carrera", content: plain })
  })

  it("apagarlo saca el campo de la lista del docente y encenderlo lo devuelve", async () => {
    const { payload } = await mountCard({ template, fieldId: "f2" })
    await chooseInCardMenu("f2", "El docente puede modificarlo")
    expect(payload().teacher_fields).toEqual(["descripcion"])
    expect(payload().sections[0]!.fields[1]!.quien_llena).toBe("institucional")
    await chooseInCardMenu("f2", "El docente puede modificarlo")
    expect(payload().teacher_fields).toEqual(["descripcion", "conducta"])
    expect(payload().sections[0]!.fields[1]!.quien_llena).toBe("carrera")
  })
})
