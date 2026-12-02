import { fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as templateApi from "@/api/template"
import { ApiError } from "@/api/client"
import type { AppliedTableCode, TemplateDraftPayload, TemplatePayload } from "@/api/template"
import { body, byText, click, mountBuilder, selectField, selectSection, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { setTemplateRuntime, templateRuntime } from "@/lib/blocks/runtime"
import { readableJson } from "@/lib/readableJson"
import type { BlockDefinition, TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import definition from "@silabos/shared/test/fixtures/template-definition.json"
import { emptyDocument } from "@/types/configuration"

vi.mock("@/api/template", async (original) => ({
  ...(await original<typeof templateApi>()),
  getTemplateBlockCode: vi.fn(),
  applyTemplateBlockCode: vi.fn(),
  getTemplateSchema: vi.fn(),
  importTemplateJson: vi.fn(),
  checkTemplateDraft: vi.fn(),
  getTemplateDraftImpact: vi.fn(),
}))
vi.mock("@/components/domain/configuration/TemplateCodeEditor", () => ({
  TemplateCodeEditor: ({ value, onChange, label, readOnly }: { value: string; onChange: (value: string) => void; label: string; readOnly?: boolean }) => (
    <textarea aria-label={label} value={value} disabled={readOnly} onChange={(event) => onChange(event.target.value)} />
  ),
}))

type Template = NonNullable<TemplatePayload["template"]>
const unitsCode = { titulo: "Distribución y planificación de las unidades", campos: { unidades: { tipo: "lista", titulo: "unidad", campos: { nombre: { tipo: "texto", titulo: "Nombre de la unidad" } } } } }
const catalog = { colores: { azul: "#4F81BD" }, estilos: { encabezado: { es_encabezado: true } } }
const unitsBlock = (definition as unknown as TemplateDefinitionPayload).blocks.unidades as BlockDefinition
const template: Template = {
  id: "t1", name: "Plantilla", description: null, titleBlock: { text: "SÍLABO" },
  sections: [{ id: "s1", key: "plan", title: "Planificación", orientation: "portrait", fields: [
    { id: "f1", key: "unidades", label: "Unidades", quien_llena: "carrera", content: { type: "doc", content: [{ type: "documentBlock", attrs: { kind: "unidades", props: {}, value: {} } }] } },
    { id: "f2", key: "nota", label: "Nota", quien_llena: "carrera", content: emptyDocument() },
  ] }],
}

const codeArea = (): HTMLTextAreaElement | null => body().querySelector<HTMLTextAreaElement>('[data-block-code] textarea')
const openCode = async (): Promise<void> => {
  const tab = [...body().querySelectorAll<HTMLElement>('[role="tab"]')].find((item) => item.textContent?.trim() === "Código")
  expect(tab).toBeTruthy()
  fireEvent.mouseDown(tab!)
  await settle()
}
const edit = async (value: string): Promise<void> => {
  fireEvent.change(codeArea()!, { target: { value } })
  await settle()
}
const apply = async (): Promise<void> => click(body().querySelector("[data-code-apply]"))
const save = async (): Promise<void> => click(byText("button", "Guardar"))
const saved = (): TemplateDraftPayload => vi.mocked(templateApi.importTemplateJson).mock.calls[0]![1] as TemplateDraftPayload

describe("TemplateVisualBuilder: pestaña «Código»", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
    vi.mocked(templateApi.getTemplateSchema).mockResolvedValue({ $defs: {} })
    vi.mocked(templateApi.getTemplateBlockCode).mockImplementation(async (_id, _draft, target) => ({ code: "table" in target ? unitsCode : { clave: "plan", titulo: "Planificación", campos: [] }, catalog }))
    vi.mocked(templateApi.importTemplateJson).mockResolvedValue({ message: "ok" })
    vi.mocked(templateApi.checkTemplateDraft).mockResolvedValue({ problems: [] })
    vi.mocked(templateApi.getTemplateDraftImpact).mockResolvedValue({ affected: false, in_progress: 0, keep: 0, lose: 0, back_to_draft: 0, careers: [] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("al elegir la tabla de unidades, «Código» muestra solo su JSON en español", async () => {
    const { payload } = await mountBuilder({ template })
    await selectField("f1")
    await openCode()

    expect(body().querySelector("[data-code-target]")!.textContent).toContain("Tabla «Distribución y planificación de las unidades»")
    expect(templateApi.getTemplateBlockCode).toHaveBeenCalledWith("t1", payload(), { table: "unidades" })
    expect(codeArea()!.value).toBe(readableJson(unitsCode))
    expect(codeArea()!.getAttribute("aria-label")).toBe("Código de Tabla «Distribución y planificación de las unidades»")
  })

  it("aplicar el JSON editado de unidades cambia el borrador y la hoja, y viaja al guardar sin pasar por el diseñador", async () => {
    const applied: AppliedTableCode = { kind: "unidades", definition: { ...unitsBlock, label: "Unidades de estudio" }, fields: { unidades: { type: "doc", content: [{ type: "documentBlock", attrs: { kind: "unidades", props: [], value: [] } }] } }, changed: true }
    vi.mocked(templateApi.applyTemplateBlockCode).mockResolvedValue({ table: applied })
    await mountBuilder({ template })
    await selectField("f1")
    await openCode()
    const edited = { ...unitsCode, titulo: "Unidades de estudio" }
    await edit(JSON.stringify(edited, null, 2))
    await apply()

    expect(templateApi.applyTemplateBlockCode).toHaveBeenCalledWith("t1", expect.objectContaining({ version: 1 }), { table: "unidades" }, edited, catalog)
    expect(templateRuntime().definition?.blocks.unidades?.label).toBe("Unidades de estudio")
    expect(body().querySelector("[data-code-errors]")).toBeNull()
    await save()
    expect(saved().block_code).toEqual({ unidades: applied.definition })
    expect(saved()).not.toHaveProperty("block_changes")
    expect(saved().sections[0]!.fields[0]!.content).toEqual((applied.fields as Record<string, unknown>).unidades)
  })

  it("un JSON que el servidor rechaza muestra el error con su ruta en español y deja el borrador igual", async () => {
    vi.mocked(templateApi.applyTemplateBlockCode).mockRejectedValue(new ApiError("Datos inválidos", 422, { "tablas.unidades.campos.unidades.campos.nombre.tipo": ["El tipo «nada» no existe."] }))
    const { payload } = await mountBuilder({ template })
    await selectField("f1")
    await openCode()
    const before = JSON.stringify(payload())
    await edit(JSON.stringify({ ...unitsCode, campos: { unidades: { tipo: "lista", campos: { nombre: { tipo: "nada" } } } } }))
    await apply()

    expect(body().querySelector('[data-code-errors]')!.textContent).toContain("tablas.unidades.campos.unidades.campos.nombre.tipo: El tipo «nada» no existe")
    expect(JSON.stringify(payload())).toBe(before)
    expect(templateRuntime().definition?.blocks.unidades?.label).toBe(unitsBlock.label)
  })

  it("un JSON mal escrito se explica sin llamar al servidor", async () => {
    await mountBuilder({ template })
    await selectField("f1")
    await openCode()
    await edit('{ "titulo": ')
    await apply()

    expect(templateApi.applyTemplateBlockCode).not.toHaveBeenCalled()
    expect(body().querySelector('[data-code-errors]')!.textContent).toContain("El JSON no es válido")
  })

  it("aplicar el JSON sin cambios deja el borrador idéntico y no marca cambios", async () => {
    const { payload } = await mountBuilder({ template })
    await selectField("f1")
    await openCode()
    const before = JSON.stringify(payload())
    await edit(readableJson(unitsCode).replaceAll("\n", " "))
    await apply()

    expect(templateApi.applyTemplateBlockCode).not.toHaveBeenCalled()
    expect(JSON.stringify(payload())).toBe(before)
    expect(body().querySelector("[data-unsaved]")).toBeNull()
  })

  it("«Descartar» vuelve al JSON del bloque", async () => {
    await mountBuilder({ template })
    await selectField("f1")
    await openCode()
    await edit("{}")
    await click(body().querySelector("[data-code-discard]"))

    expect(codeArea()!.value).toBe(readableJson(unitsCode))
  })

  it("al elegir una sección muestra su JSON y aplicarlo cambia la sección en la hoja", async () => {
    vi.mocked(templateApi.applyTemplateBlockCode).mockResolvedValue({
      section: { key: "plan", title: "Plan de la asignatura", orientation: "landscape", changed: true, fields: [
        { key: "unidades", label: "Unidades", quien_llena: "carrera", content: template.sections[0]!.fields[0]!.content },
        { key: "nota", label: "Nota final", quien_llena: "carrera", content: emptyDocument() },
      ] },
    })
    const { payload } = await mountBuilder({ template })
    await selectSection("Planificación")
    await openCode()

    expect(templateApi.getTemplateBlockCode).toHaveBeenLastCalledWith("t1", expect.objectContaining({ version: 1 }), { section: "plan" })
    await edit(JSON.stringify({ clave: "plan", titulo: "Plan de la asignatura", orientacion: "horizontal", campos: [] }))
    await apply()

    const section = payload().sections[0]!
    expect([section.title, section.orientation, section.fields.map((field) => field.label)]).toEqual(["Plan de la asignatura", "landscape", ["Unidades", "Nota final"]])
    expect(body().querySelector<HTMLTextAreaElement>('[aria-label="Sección Plan de la asignatura"]')).not.toBeNull()
  })
})
