import { act, render } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { TemplatePayload } from "@/api/template"
import { TemplateFieldContent } from "@/components/domain/configuration/TemplateFieldContent"
import { body, chooseFiller, mountBuilder, selectField } from "@/components/domain/configuration/templateBuilderTesting"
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
const checked = (): string => body().querySelector('[data-field-filler] [data-state="on"]')!.textContent!.trim()

describe("«¿Quién lo llena?» en el editor de la plantilla", () => {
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

  it("ofrece dos opciones y un campo que no es texto fijo lo llena el docente, también el que antes llenaba Coordinación", async () => {
    const { payload } = await mountBuilder({ template })
    expect(payload().teacher_fields).toEqual(["descripcion", "conducta"])
    await selectField("f1")
    expect(checked()).toBe("Docente")
    expect([...body().querySelectorAll("[data-field-filler] button")].map((button) => button.textContent!.trim())).toEqual(["Nadie (texto fijo)", "Docente"])
    expect(payload().sections[0]!.fields[0]).toEqual({ key: "descripcion", label: "Descripción", quien_llena: "carrera", content: plain })
  })

  it("«Nadie (texto fijo)» saca el campo de la lista del docente y «Docente» lo devuelve", async () => {
    const { payload } = await mountBuilder({ template })
    await selectField("f2")
    await chooseFiller("Nadie (texto fijo)")
    expect(payload().teacher_fields).toEqual(["descripcion"])
    expect(payload().sections[0]!.fields[1]!.quien_llena).toBe("institucional")
    await chooseFiller("Docente")
    expect(payload().teacher_fields).toEqual(["descripcion", "conducta"])
    expect(payload().sections[0]!.fields[1]!.quien_llena).toBe("carrera")
  })

  it("una propuesta del asistente no cambia quién llena los campos", async () => {
    const { payload, handle } = await mountBuilder({ template })
    const sections = payload().sections
    act(() => handle.current!.applyProposal({ id: "p", status: "pendiente", draft_version: "v", changes: [], changed: { sections: [], fields: [] }, sections }))
    expect(payload().teacher_fields).toEqual(["descripcion", "conducta"])
  })
})
