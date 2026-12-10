import { render } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { TemplatePayload } from "@/api/template"
import { TemplateFieldContent } from "@/components/domain/configuration/TemplateFieldContent"
import { body, chooseFiller, fillerOn, teacherSwitch } from "@/components/domain/configuration/templateBuilderTesting"
import { mountCard, openSettings } from "@/components/domain/configuration/templateFormTesting"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

vi.mock("@/api/template")

type Template = NonNullable<TemplatePayload["template"]>
const plain: DocumentNode = { type: "doc", content: [{ type: "paragraph" }] }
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

  it("la etiqueta del campo dice quién lo llena: solo «Docente» o «Nadie (texto fijo)»", () => {
    for (const [field, label] of [[template.sections[0]!.fields[0]!, "Docente"], [template.sections[0]!.fields[1]!, "Docente"], [{ ...template.sections[0]!.fields[0]!, quien_llena: "institucional" as const }, "Nadie (texto fijo)"]] as const) {
      const view = render(<TemplateFieldContent field={field} />)
      expect(view.container.querySelector("[data-field-responsible]")!.textContent).toBe(label)
      view.unmount()
    }
  })

  it("es un interruptor, encendido en un campo que no es texto fijo, también el que antes llenaba Coordinación", async () => {
    const { payload } = await mountCard({ template, fieldId: "f1" })
    await openSettings("f1")
    expect(payload().teacher_fields).toEqual(["descripcion", "conducta"])
    expect(fillerOn()).toBe("Docente")
    expect(teacherSwitch()!.getAttribute("role")).toBe("switch")
    expect(body().querySelector("[data-field-filler]")!.textContent).toContain("El docente puede modificarlo")
    expect(payload().sections[0]!.fields[0]).toEqual({ key: "descripcion", label: "Descripción", quien_llena: "carrera", content: plain })
  })

  it("apagarlo saca el campo de la lista del docente y encenderlo lo devuelve", async () => {
    const { payload } = await mountCard({ template, fieldId: "f2" })
    await openSettings("f2")
    await chooseFiller("Nadie (texto fijo)")
    expect(payload().teacher_fields).toEqual(["descripcion"])
    expect(payload().sections[0]!.fields[1]!.quien_llena).toBe("institucional")
    await chooseFiller("Docente")
    expect(payload().teacher_fields).toEqual(["descripcion", "conducta"])
    expect(payload().sections[0]!.fields[1]!.quien_llena).toBe("carrera")
  })
})
