import { fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as templateApi from "@/api/template"
import { ApiError } from "@/api/client"
import type { AppliedTableCode, TemplateDraftPayload, TemplatePayload } from "@/api/template"
import { body, click, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { buttonIn, card, mountCard, mountForm, pick } from "@/components/domain/configuration/templateFormTesting"
import { setTemplateRuntime, templateRuntime } from "@/lib/blocks/runtime"
import { readableJson } from "@/lib/readableJson"
import type { BlockDefinition, TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import definition from "@silabos/shared/test/fixtures/template-definition.json"
import { emptyDocument } from "@/types/configuration"

vi.mock("@/api/template", async (original) => ({
  ...(await original<typeof templateApi>()),
  getTemplateBlockCode: vi.fn(),
  applyTemplateBlockCode: vi.fn(),
  getTemplateForm: vi.fn(),
  saveTemplateForm: vi.fn(),
  getTemplateSchema: vi.fn(),
  importTemplateJson: vi.fn(),
  checkTemplateDraft: vi.fn(),
  getTemplateDraftImpact: vi.fn(),
  previewTemplateDraft: vi.fn(),
  getTemplateAiPermissions: vi.fn(),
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

const dialog = (): HTMLElement => body().querySelector<HTMLElement>('[role="dialog"][data-card-more]')!
const code = (): HTMLElement => dialog().querySelector<HTMLElement>('[data-more-part="codigo"]')!
const codeArea = (): HTMLTextAreaElement | null => code().querySelector<HTMLTextAreaElement>("[data-block-code] textarea")
const openMore = async (): Promise<void> => {
  await pick(buttonIn(card("f1").querySelector<HTMLElement>("[data-card-simple]")!, "Más ajustes")!)
}
const openTable = async () => {
  const mounted = await mountCard({ template, fieldId: "f1" })
  await openMore()
  return mounted
}
const edit = async (value: string): Promise<void> => {
  fireEvent.change(codeArea()!, { target: { value } })
  await settle()
}
const apply = async (): Promise<void> => click(code().querySelector("[data-code-apply]"))
const save = async (): Promise<void> => {
  await click(buttonIn(dialog(), "Cerrar"))
  await pick(buttonIn(body().querySelector<HTMLElement>("[data-form-topbar]")!, "Guardar")!)
}
const saved = (): TemplateDraftPayload => vi.mocked(templateApi.importTemplateJson).mock.calls[0]![1] as TemplateDraftPayload

describe("«Más ajustes» de una tabla: «Código»", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
    vi.mocked(templateApi.getTemplateSchema).mockResolvedValue({ $defs: {} })
    vi.mocked(templateApi.getTemplateBlockCode).mockResolvedValue({ code: unitsCode, catalog })
    vi.mocked(templateApi.importTemplateJson).mockResolvedValue({ message: "ok" })
    vi.mocked(templateApi.getTemplateForm).mockReset().mockResolvedValue({ formulario: { secciones: [] }, documento: { type: "doc", content: [] }, variables_sistema: [] })
    vi.mocked(templateApi.saveTemplateForm).mockReset().mockResolvedValue({ message: "ok", formulario: { secciones: [] } })
    vi.mocked(templateApi.checkTemplateDraft).mockResolvedValue({ problems: [] })
    vi.mocked(templateApi.getTemplateDraftImpact).mockResolvedValue({ affected: false, in_progress: 0, keep: 0, lose: 0, back_to_draft: 0, careers: [] })
    vi.mocked(templateApi.previewTemplateDraft).mockResolvedValue({ sheets: [], sections: [] } as unknown as Awaited<ReturnType<typeof templateApi.previewTemplateDraft>>)
    vi.mocked(templateApi.getTemplateAiPermissions).mockResolvedValue({ fields: [] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("al elegir la tabla de unidades, «Código» muestra solo su JSON en español", async () => {
    const { payload } = await openTable()

    expect(code().querySelector("[data-code-target]")!.textContent).toContain("Tabla «Distribución y planificación de las unidades»")
    expect(templateApi.getTemplateBlockCode).toHaveBeenCalledWith("t1", payload(), { table: "unidades" })
    expect(codeArea()!.value).toBe(readableJson(unitsCode))
    expect(codeArea()!.getAttribute("aria-label")).toBe("Código de Tabla «Distribución y planificación de las unidades»")
  })

  it("aplicar el JSON editado de unidades cambia el borrador y viaja al guardar sin pasar por el diseñador", async () => {
    const applied: AppliedTableCode = { kind: "unidades", definition: { ...unitsBlock, label: "Unidades de estudio" }, fields: { unidades: { type: "doc", content: [{ type: "documentBlock", attrs: { kind: "unidades", props: [], value: [] } }] } }, changed: true }
    vi.mocked(templateApi.applyTemplateBlockCode).mockResolvedValue({ table: applied })
    await mountForm({ template })
    await pick(card("f1"))
    await openMore()
    const edited = { ...unitsCode, titulo: "Unidades de estudio" }
    await edit(JSON.stringify(edited, null, 2))
    await apply()

    expect(templateApi.applyTemplateBlockCode).toHaveBeenCalledWith("t1", expect.objectContaining({ version: 1 }), { table: "unidades" }, edited, catalog)
    expect(templateRuntime().definition?.blocks.unidades?.label).toBe("Unidades de estudio")
    expect(code().querySelector("[data-code-errors]")).toBeNull()
    await save()
    expect(saved().block_code).toEqual({ unidades: applied.definition })
    expect(saved()).not.toHaveProperty("block_changes")
    expect(saved().sections[0]!.fields[0]!.content).toEqual((applied.fields as Record<string, unknown>).unidades)
  })

  it("un JSON que el servidor rechaza muestra el error con su ruta en español y deja el borrador igual", async () => {
    vi.mocked(templateApi.applyTemplateBlockCode).mockRejectedValue(new ApiError("Datos inválidos", 422, { "tablas.unidades.campos.unidades.campos.nombre.tipo": ["El tipo «nada» no existe."] }))
    const { payload } = await openTable()
    const before = JSON.stringify(payload())
    await edit(JSON.stringify({ ...unitsCode, campos: { unidades: { tipo: "lista", campos: { nombre: { tipo: "nada" } } } } }))
    await apply()

    expect(code().querySelector("[data-code-errors]")!.textContent).toContain("tablas.unidades.campos.unidades.campos.nombre.tipo: El tipo «nada» no existe")
    expect(JSON.stringify(payload())).toBe(before)
    expect(templateRuntime().definition?.blocks.unidades?.label).toBe(unitsBlock.label)
  })

  it("un JSON mal escrito se explica sin llamar al servidor", async () => {
    await openTable()
    await edit('{ "titulo": ')
    await apply()

    expect(templateApi.applyTemplateBlockCode).not.toHaveBeenCalled()
    expect(code().querySelector("[data-code-errors]")!.textContent).toContain("El JSON no es válido")
  })

  it("aplicar el JSON sin cambios deja el borrador idéntico y no marca cambios", async () => {
    const { payload, draft } = await openTable()
    const before = JSON.stringify(payload())
    await edit(readableJson(unitsCode).replaceAll("\n", " "))
    await apply()

    expect(templateApi.applyTemplateBlockCode).not.toHaveBeenCalled()
    expect(JSON.stringify(payload())).toBe(before)
    expect(draft().status).toBe("saved")
  })

  it("«Descartar» vuelve al JSON del bloque", async () => {
    await openTable()
    await edit("{}")
    await click(code().querySelector("[data-code-discard]"))

    expect(codeArea()!.value).toBe(readableJson(unitsCode))
  })
})
