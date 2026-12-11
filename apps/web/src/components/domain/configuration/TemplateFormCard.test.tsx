import { fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as templateApi from "@/api/template"
import type { TemplateDraftPayload, TemplatePayload } from "@/api/template"
import { body, click, settle, undoShortcut } from "@/components/domain/configuration/templateBuilderTesting"
import { buttonIn, card, changedFields, confirmRemove, mountCard, mountForm, officialTemplate, openMenu, pick, typeIn } from "@/components/domain/configuration/templateFormTesting"
import { toast } from "@/lib/toast"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import { emptyResponse, type ResponseSettings } from "@silabos/shared/lib/responseKinds"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template")
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

type Template = NonNullable<TemplatePayload["template"]>
const payloadText = (payload: TemplateDraftPayload): string => JSON.stringify(payload)
const withDescription = (kind: string, settings: ResponseSettings = {}): Template => {
  const template = officialTemplate()
  const content: DocumentNode = { type: "doc", content: [{ type: "paragraph", content: [emptyResponse(kind, [], settings)] }] }
  return { ...template, sections: template.sections.map((section) => ({ ...section, fields: section.fields.map((field) => (field.id === "f-descripcion" ? { ...field, content } : field)) })) }
}
const responseOf = (payload: TemplateDraftPayload, key: string): DocumentNode =>
  payload.sections.flatMap((section) => section.fields).find((field) => field.key === key)!.content.content![0]!.content![0]!
const typeOf = (id: string): string => card(id).querySelector("[data-card-type]")!.textContent!.trim()
const typeItems = (): HTMLElement[] => [...body().querySelectorAll<HTMLElement>('[role="menuitemradio"]')]
const chooseType = async (id: string, label: string): Promise<void> => {
  await openMenu(card(id).querySelector("[data-card-type]"))
  const item = typeItems().find((entry) => entry.textContent?.trim() === label)
  expect(item, label).toBeTruthy()
  fireEvent.click(item!)
  await settle()
}
const alert = (): HTMLElement | null => body().querySelector('[role="alertdialog"]')
const option = (id: string, index: number): HTMLInputElement => card(id).querySelector<HTMLInputElement>(`[aria-label="Opción ${index}"]`)!
const optionTitles = (id: string): string[] => [...card(id).querySelectorAll<HTMLInputElement>('[data-card-options] input[aria-label^="Opción "]')].map((input) => input.value)

describe("TemplateFormCard", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
    vi.mocked(templateApi.getTemplateAiPermissions).mockResolvedValue({ fields: [] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("el menú de tipos tiene separadores, y cambiar a un tipo sin opciones avisa antes de perderlas", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    const base = payload()

    await openMenu(card("f-nombre_campus").querySelector("[data-card-type]"))
    const menu = body().querySelector('[role="menu"]')!
    expect([...menu.querySelectorAll('[role="menuitemradio"], [role="separator"]')].map((child) => (child.getAttribute("role") === "separator" ? "|" : child.textContent?.trim()))).toEqual([
      "Respuesta corta", "Párrafo", "Varias respuestas", "|", "Elegir una", "Elegir varias", "Elegir y mostrar", "|", "Número", "Fecha", "|", "Tabla",
    ])
    fireEvent.keyDown(menu, { key: "Escape" })
    await settle()

    await chooseType("f-nombre_campus", "Elegir varias")
    expect(alert()).toBeNull()
    expect(typeOf("f-nombre_campus")).toBe("Elegir varias")
    expect(responseOf(payload(), "nombre_campus").attrs).toMatchObject({ kind: "varias", id: "campus", options: responseOf(base, "nombre_campus").attrs!.options })

    await chooseType("f-nombre_campus", "Párrafo")
    expect(alert()!.textContent).toContain("Se perderán las opciones de esta pregunta")
    await pick(buttonIn(alert()!, "Cancelar")!)
    expect(typeOf("f-nombre_campus")).toBe("Elegir varias")
    expect(responseOf(payload(), "nombre_campus").attrs!.kind).toBe("varias")

    await chooseType("f-nombre_campus", "Párrafo")
    await pick(buttonIn(alert()!, "Cambiar tipo")!)
    expect(typeOf("f-nombre_campus")).toBe("Párrafo")
    expect(responseOf(payload(), "nombre_campus").attrs).toMatchObject({ kind: "texto", options: [], id: "campus" })

    await chooseType("f-descripcion", "Elegir una")
    expect(alert()).toBeNull()
    expect(responseOf(payload(), "descripcion").attrs).toMatchObject({ kind: "una", options: [{ const: "o1", title: "Opción 1" }] })
    expect(changedFields(base, payload())).toEqual(["nombre_campus", "descripcion"])
  })

  it.each(["f-conducta_etica", "f-unidades", "f-verificacion_bibliografia"])("una pregunta del formato anterior (%s) muestra solo su nombre, el aviso y «Eliminar»", async (id) => {
    const template = officialTemplate()
    const cards = await mountCard({ template, fieldId: id })
    const base = payloadText(cards.payload())
    const field = template.sections.flatMap((section) => section.fields).find((item) => item.id === id)!

    expect([...card(id).querySelectorAll("article p")].map((line) => line.textContent)).toEqual([field.label || "Sin nombre", "Es del formato anterior. Elimínela y créela de nuevo"])
    expect([...card(id).querySelectorAll("article button")].map((button) => button.textContent)).toEqual(["Eliminar"])
    expect(card(id).querySelector("input, textarea, [contenteditable]")).toBeNull()
    expect(payloadText(cards.payload())).toBe(base)
    cards.unmount()
  })

  it("una pregunta del formato anterior se mueve, se elimina y se recupera con su contenido intacto", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    const base = payload()
    const keys = (): string[] => payload().sections.find((section) => section.key === "identificacion")!.fields.map((field) => field.key)

    await pick(card("f-correquisitos_asignatura").querySelector<HTMLElement>("[data-move-up]")!)
    expect(keys().slice(0, 3)).toEqual(["asignatura", "correquisitos_asignatura", "nombre_campus"])
    expect(changedFields(base, payload())).toEqual([])
    await undoShortcut()

    await click(buttonIn(card("f-correquisitos_asignatura"), "Eliminar"))
    expect(changedFields(base, payload())).toEqual([])
    await confirmRemove()
    expect(changedFields(base, payload())).toEqual(["correquisitos_asignatura"])
    expect(keys()).not.toContain("correquisitos_asignatura")
    expect(vi.mocked(toast.success).mock.calls.at(-1)![0]).toBe("Pregunta eliminada")

    await undoShortcut()
    expect(payloadText(payload())).toBe(payloadText(base))
  })

  it("«Respuesta corta» no muestra líneas de ayuda en la tarjeta y se guarda en una sola línea", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    const base = payload()

    await chooseType("f-descripcion", "Respuesta corta")
    expect(typeOf("f-descripcion")).toBe("Respuesta corta")
    expect(card("f-descripcion").querySelector("[data-card-short], [data-card-description]")).toBeNull()
    expect(card("f-descripcion").textContent).not.toContain("Texto de respuesta corta")
    expect(card("f-descripcion").textContent).not.toContain("Una sola línea")
    expect(responseOf(payload(), "descripcion").attrs).toEqual({ kind: "texto", options: [], value: "", singleLine: true })

    await chooseType("f-descripcion", "Párrafo")
    expect(responseOf(payload(), "descripcion").attrs).toEqual({ kind: "texto", options: [], value: "", format: false })
    expect(changedFields(base, payload())).toEqual(["descripcion"])
  })

  it("una «Escala lineal» guardada pide desde, hasta y las etiquetas de los extremos", async () => {
    const { payload } = await mountForm({ template: withDescription("escala") })

    const scale = card("f-descripcion")
    expect([scale.querySelector<HTMLSelectElement>("[data-response-scale-min]")!.value, scale.querySelector<HTMLSelectElement>("[data-response-scale-max]")!.value]).toEqual(["1", "5"])
    await typeIn(scale.querySelector("[data-response-scale-min]"), "0")
    await typeIn(scale.querySelector("[data-response-scale-max]"), "10")
    await typeIn(scale.querySelector("[data-response-min-label]"), "Nada ")
    expect(scale.querySelector<HTMLInputElement>("[data-response-min-label]")!.value).toBe("Nada ")
    await typeIn(scale.querySelector("[data-response-min-label]"), "Nada de acuerdo")
    expect(scale.querySelector(`label[for="${scale.querySelector("[data-response-min-label]")!.id}"]`)!.textContent).toBe("Etiqueta del 0")
    expect(responseOf(payload(), "descripcion").attrs).toEqual({ kind: "escala", options: [], value: null, scaleMin: 0, scaleMax: 10, minLabel: "Nada de acuerdo" })
  })

  it("«Fecha» no pide nada más", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })

    await chooseType("f-descripcion", "Fecha")
    expect(responseOf(payload(), "descripcion").attrs).toEqual({ kind: "fecha", options: [], value: "" })
    expect(card("f-descripcion").querySelector("[data-card-decimals], [data-response-scale-min], [data-card-options]")).toBeNull()
  })

  it("en las opciones, Enter agrega la siguiente, Retroceso borra una vacía y pegar varias líneas agrega una por línea, sin botón «Pegar varias»", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    await pick(card("f-nombre_campus"))
    const before = optionTitles("f-nombre_campus")
    expect(before).toHaveLength(5)

    fireEvent.keyDown(option("f-nombre_campus", 5), { key: "Enter" })
    await settle()
    expect(optionTitles("f-nombre_campus")).toEqual([...before, ""])
    expect(document.activeElement).toBe(option("f-nombre_campus", 6))
    await typeIn(option("f-nombre_campus", 6), "Extensión Echeandía")
    expect((responseOf(payload(), "nombre_campus").attrs!.options as Array<{ title: string }>).map((item) => item.title)).toEqual([...before, "Extensión Echeandía"])

    fireEvent.keyDown(option("f-nombre_campus", 6), { key: "Enter" })
    await settle()
    fireEvent.keyDown(option("f-nombre_campus", 7), { key: "Backspace" })
    await settle()
    expect(optionTitles("f-nombre_campus")).toEqual([...before, "Extensión Echeandía"])
    expect(document.activeElement).toBe(option("f-nombre_campus", 6))

    fireEvent.keyDown(option("f-nombre_campus", 2), { key: "ArrowUp", altKey: true })
    await settle()
    expect(optionTitles("f-nombre_campus").slice(0, 2)).toEqual([before[1], before[0]])

    expect(buttonIn(card("f-nombre_campus"), "Pegar varias")).toBeUndefined()
    fireEvent.keyDown(option("f-nombre_campus", 6), { key: "Enter" })
    await settle()
    fireEvent.paste(option("f-nombre_campus", 7), { clipboardData: { getData: () => "Sede Norte\n\nSede Sur\n" } })
    await settle()
    const titles = (responseOf(payload(), "nombre_campus").attrs!.options as Array<{ title: string }>).map((item) => item.title)
    expect(titles.slice(-2)).toEqual(["Sede Norte", "Sede Sur"])
    expect(new Set((responseOf(payload(), "nombre_campus").attrs!.options as Array<{ const: string }>).map((item) => item.const)).size).toBe(titles.length)
  })
})
