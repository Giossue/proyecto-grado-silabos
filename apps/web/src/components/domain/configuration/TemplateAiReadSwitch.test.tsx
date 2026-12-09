import { act, fireEvent } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client"
import * as templateApi from "@/api/template"
import type { TemplatePayload } from "@/api/template"
import { body, byText, chooseFiller, click, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { addInSection, card, cardButton, mountCard, mountForm, openSettings, pick } from "@/components/domain/configuration/templateFormTesting"
import { toast } from "@/lib/toast"
import { emptyDocument, type FieldResponsible } from "@/types/configuration"

vi.mock("@/api/template")
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

const PROTECTED = "Tiene datos de estudiantes con discapacidad"
const UNSAVED = "Guarde la plantilla para activarlo"
const NOBODY = "Nadie lo llena: la IA no lo lee"

type Template = NonNullable<TemplatePayload["template"]>
const field = (id: string, key: string, label: string, quien_llena: FieldResponsible = "carrera") => ({ id, key, label, quien_llena, content: emptyDocument() })
const template: Template = {
  id: "t1", name: "Plantilla", description: null, titleBlock: { text: "SÍLABO" },
  sections: [{ id: "s1", key: "uno", title: "Uno", orientation: "portrait", fields: [
    field("f1", "descripcion", "Descripción"),
    field("f2", "asignatura", "Identificación"),
    field("f3", "evaluacion", "Evaluación", "institucional"),
    field("f4", "campo", "Anexo"),
  ] }],
}

let allowed: Set<string>
const entries = (): templateApi.TemplateAiPermission[] => template.sections[0]!.fields.map((item) => {
  const blocked = item.id === "f2" ? `${PROTECTED}.` : item.id === "f3" ? `${NOBODY}.` : null
  return { id: item.id, key: item.key, readable: blocked === null && allowed.has(item.id), blocked_reason: blocked }
})

const switches = (): HTMLButtonElement[] => [...body().querySelectorAll<HTMLButtonElement>('[role="switch"]')]
const labelOf = (control: HTMLButtonElement): string => body().querySelector(`label[for="${control.id}"]`)?.textContent ?? ""
const aiSwitch = (): HTMLButtonElement => switches().find((control) => labelOf(control) === "La IA puede leerlo")!
const checked = (): string | null => aiSwitch().getAttribute("aria-checked")
const description = (): string => (aiSwitch().getAttribute("aria-describedby") ?? "").split(" ").map((id) => (id ? (document.getElementById(id)?.textContent ?? "") : "")).join(" ").trim()
const state = () => ({ checked: checked(), disabled: aiSwitch().disabled, description: description() })

describe("«La IA puede leerlo» en la tarjeta", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    allowed = new Set(["f1"])
    vi.mocked(templateApi.getTemplateAiPermissions).mockImplementation(async () => ({ fields: entries() }))
    vi.mocked(templateApi.setTemplateAiPermission).mockImplementation(async (_templateId, fieldId, readable) => {
      if (readable) allowed.add(fieldId)
      else allowed.delete(fieldId)
      return { message: readable ? "La IA ya puede leer este campo." : "La IA ya no lee este campo.", field: entries().find((item) => item.id === fieldId)! }
    })
  })

  it("muestra lo que guarda el servidor para cada campo", async () => {
    const first = await mountCard({ template, fieldId: "f1" })
    await openSettings("f1")
    expect(state()).toEqual({ checked: "true", disabled: false, description: "" })
    expect(templateApi.getTemplateAiPermissions).toHaveBeenCalledWith("t1")
    first.unmount()

    await mountCard({ template, fieldId: "f4" })

    await openSettings("f4")
    expect(state()).toEqual({ checked: "false", disabled: false, description: "" })
  })

  it("mientras guarda no admite otro cambio y, si el servidor lo rechaza, avisa y queda como estaba", async () => {
    let fail: (reason: unknown) => void = () => undefined
    vi.mocked(templateApi.setTemplateAiPermission).mockImplementation(() => new Promise((_resolve, reject) => {
      fail = reject
    }))
    await mountCard({ template, fieldId: "f4" })
    await openSettings("f4")

    await click(aiSwitch())
    expect(aiSwitch().disabled).toBe(true)

    await act(async () => fail(new ApiError("No se pudo", 422, { readable: ["Este campo está bloqueado."] })))
    await settle()
    expect(toast.error).toHaveBeenCalledWith("Este campo está bloqueado")
    expect(state()).toEqual({ checked: "false", disabled: false, description: "" })
  })

  it.each([
    ["f2", PROTECTED],
    ["f3", NOBODY],
  ])("deja apagado y sin uso el campo bloqueado %s, con el motivo", async (id, reason) => {
    allowed = new Set(["f2", "f3"])
    await mountCard({ template, fieldId: id })
    await openSettings(id)

    expect(state()).toEqual({ checked: "false", disabled: true, description: reason })
    fireEvent.click(aiSwitch())
    await settle()
    expect(templateApi.setTemplateAiPermission).not.toHaveBeenCalled()
  })

  it("pide guardar cuando el borrador dice «Docente» y la plantilla guardada todavía dice «Nadie»", async () => {
    await mountCard({ template, fieldId: "f3" })
    await openSettings("f3")
    await chooseFiller("Docente")
    expect(state()).toEqual({ checked: "false", disabled: true, description: UNSAVED })
  })

  it("una pregunta nueva con la clave de una borrada se marca como nueva, para que no herede su permiso", async () => {
    const { payload } = await mountForm({ template })
    expect(payload()).not.toHaveProperty("new_fields")

    await pick(cardButton(card("f4"), "Eliminar")!)
    await pick(card("f3"))
    await addInSection("s1", "Agregar pregunta")

    expect(payload().sections[0]!.fields.map((item) => item.key)).toEqual(["descripcion", "asignatura", "evaluacion", "campo"])
    expect(payload().new_fields).toEqual(["campo"])
  })

  it("no deja cambiar nada hasta conocer el permiso y, si no carga, ofrece reintentar", async () => {
    vi.mocked(templateApi.getTemplateAiPermissions).mockRejectedValueOnce(new ApiError("Error", 500))
    await mountCard({ template, fieldId: "f1" })
    await openSettings("f1")

    expect(state()).toEqual({ checked: "false", disabled: true, description: "No se pudo cargar el permiso" })
    await click(byText("button", "Reintentar"))
    expect(state()).toEqual({ checked: "true", disabled: false, description: "" })
  })
})
