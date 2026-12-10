import { readFileSync } from "node:fs"
import path from "node:path"
import { act, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client"
import * as templateApi from "@/api/template"
import type { DesignedTable, TemplateDraftPayload, TemplatePayload } from "@/api/template"
import { settle } from "@/components/domain/configuration/templateBuilderTesting"
import { conditionSourcesBefore } from "@/components/domain/configuration/templateConditionSources"
import { useTemplateDraft, type TemplateDraftOptions } from "@/components/domain/configuration/useTemplateDraft"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import { layoutOf, styleDraftOf } from "@/lib/documentLayout"
import type { FieldResponsible } from "@/types/configuration"
import type { BlockDefinition, DocumentStyle, TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template")

type Template = NonNullable<TemplatePayload["template"]>
type OfficialField = { clave: string; etiqueta: string; quien_llena: FieldResponsible; contenido: Record<string, unknown>[]; etiqueta_en_documento?: boolean; ayuda?: string }
type OfficialSection = { clave: string; titulo: string; orientacion: "vertical" | "horizontal"; campos: OfficialField[] }
const folder = path.resolve(process.cwd(), "../api/src/server/configuration")
const official = JSON.parse(readFileSync(path.join(folder, "officialTemplate.json"), "utf8")) as { documento: { titulo: { texto: string } }; secciones: OfficialSection[]; campos_docente: string[] }
const contentOf = (field: OfficialField): DocumentNode => ({ type: "doc", attrs: { notacion: field.contenido } })
const orientationOf = (section: OfficialSection) => (section.orientacion === "horizontal" ? "landscape" as const : "portrait" as const)
const template: Template = {
  id: "oficial", name: "Plantilla institucional de sílabo", description: null, titleBlock: { text: official.documento.titulo.texto },
  sections: official.secciones.map((section) => ({
    id: `s-${section.clave}`, key: section.clave, title: section.titulo, orientation: orientationOf(section),
    fields: section.campos.map((field) => ({
      id: `f-${field.clave}`, key: field.clave, label: field.etiqueta, quien_llena: field.quien_llena,
      ...(official.campos_docente.includes(field.clave) ? { teacher_only: true } : {}),
      content: contentOf(field),
      ...(field.etiqueta_en_documento === false ? { label_in_document: false as const } : {}),
      ...(field.ayuda ? { help: field.ayuda } : {}),
    })),
  })),
}
const officialStyle = styleDraftOf(definition.document as unknown as DocumentStyle)
const officialPayload = (): TemplateDraftPayload => ({
  version: 1,
  title: official.documento.titulo.texto,
  layout: layoutOf(undefined),
  ...(officialStyle ? { document: officialStyle } : {}),
  sections: official.secciones.map((section) => ({
    key: section.clave, title: section.titulo.trim(), orientation: orientationOf(section),
    fields: section.campos.map((field) => ({
      key: field.clave, label: field.etiqueta.trim(), quien_llena: field.quien_llena, content: contentOf(field),
      ...(field.etiqueta_en_documento === false ? { label_in_document: false as const } : {}),
      ...(field.ayuda?.trim() ? { help: field.ayuda.trim() } : {}),
    })),
  })),
  teacher_fields: official.campos_docente,
})
const fieldsOf = (body: TemplateDraftPayload) => Object.fromEntries(body.sections.flatMap((section) => section.fields.map((field) => [field.key, JSON.stringify(field)])))
const practices: DesignedTable = {
  kind: "tabla_practicas",
  definition: { label: "Prácticas", props: {}, value: { filas: { type: "array", minItems: 1, maxItems: 10, initial: 1, items: { type: "object", properties: { tema: { type: "string", maxLength: 200, multiline: false } } } } }, rules: [], layout: [] } as unknown as BlockDefinition,
  design: { kind: "tabla_practicas", label: "Prácticas", list: "filas", item: "práctica", min: 1, max: 10, initial: 1, band: null, columns: [{ key: "tema", title: "Tema", type: "text", max_length: 200, multiline: false, width: null, required: false }] },
  initial: { filas: [{ tema: "" }] },
}
const practicesNode: DocumentNode = { type: "documentBlock", attrs: { kind: "tabla_practicas", props: {}, value: practices.initial } }
const noImpact = { affected: false, in_progress: 0, keep: 0, lose: 0, back_to_draft: 0, careers: [] }

const mount = async (options: Partial<TemplateDraftOptions> = {}) => {
  const view = renderHook((props: TemplateDraftOptions) => useTemplateDraft(props), { initialProps: { template, ...options } })
  act(() => view.result.current.start())
  await settle()
  return view
}

describe("useTemplateDraft", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
    vi.mocked(templateApi.getTemplateDraftImpact).mockResolvedValue(noImpact)
    vi.mocked(templateApi.importTemplateJson).mockResolvedValue({ message: "ok" })
    vi.mocked(templateApi.checkTemplateDraft).mockResolvedValue({ problems: [] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("envía la plantilla oficial sin tocar con el mismo cuerpo que el constructor", async () => {
    const { result } = await mount()

    expect(JSON.stringify(result.current.payload())).toBe(JSON.stringify(officialPayload()))
    expect(result.current.editing).toBe(true)
    expect(result.current.dirty).toBe(false)
    expect(result.current.status).toBe("saved")
  })

  it("guarda idéntico byte a byte todo campo que no se tocó", async () => {
    const { result } = await mount()
    const before = fieldsOf(result.current.payload())

    act(() => result.current.renameField("f-objetivo_general", "Objetivo"))
    act(() => result.current.moveSection(2, 1))
    act(() => void result.current.undo())
    act(() => void result.current.redo())
    const after = fieldsOf(result.current.payload())

    expect(JSON.parse(after.objetivo_general!).label).toBe("Objetivo")
    for (const key of Object.keys(before).filter((item) => item !== "objetivo_general")) expect(after[key], key).toBe(before[key])
  })

  it("deshace y rehace los cambios del borrador", async () => {
    const { result } = await mount()
    const label = () => result.current.sections.flatMap((section) => section.fields).find((field) => field.id === "f-descripcion")!.label

    act(() => result.current.renameField("f-descripcion", "Resumen"))
    expect(label()).toBe("Resumen")
    expect(result.current.dirty).toBe(true)
    expect(result.current.canUndo).toBe(true)

    act(() => result.current.undo())
    expect(label()).toBe("Descripción")
    expect(result.current.dirty).toBe(false)
    expect(result.current.canRedo).toBe(true)

    act(() => result.current.redo())
    expect(label()).toBe("Resumen")
    expect(result.current.dirty).toBe(true)
    expect(result.current.status).toBe("unsaved")
  })

  it("al guardar consulta el impacto y después guarda el mismo cuerpo", async () => {
    const onSaved = vi.fn()
    const { result } = await mount({ onSaved })
    act(() => result.current.renameField("f-descripcion", "Resumen"))
    const body = result.current.payload()

    await act(() => result.current.save())

    expect(templateApi.getTemplateDraftImpact).toHaveBeenCalledWith("oficial", body)
    expect(templateApi.importTemplateJson).toHaveBeenCalledWith("oficial", body)
    expect(vi.mocked(templateApi.getTemplateDraftImpact).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(templateApi.importTemplateJson).mock.invocationCallOrder[0]!)
    expect(onSaved).toHaveBeenCalledTimes(1)
    expect(result.current.editing).toBe(false)
    expect(result.current.status).toBe("saved")
  })

  it("al guardar escribe también el formulario nuevo antes de la plantilla y conserva el permiso de la IA de cada clave", async () => {
    vi.mocked(templateApi.getTemplateForm).mockResolvedValue({ formulario: { secciones: [{ clave: "x", titulo: "X", preguntas: [{ clave: "descripcion", nombre: "Descripción", tipo: "parrafo", obligatoria: true, ia_puede_leer: true }] }] }, variables_sistema: [], tiene_documento: false })
    vi.mocked(templateApi.getTemplateAiPermissions).mockResolvedValue({ fields: [] })
    vi.mocked(templateApi.saveTemplateForm).mockResolvedValue({ message: "Formulario guardado.", formulario: { secciones: [] } })
    const { result } = await mount()
    act(() => result.current.renameField("f-descripcion", "Resumen"))

    await act(() => result.current.save())

    const [id, form] = vi.mocked(templateApi.saveTemplateForm).mock.calls[0]!
    expect(id).toBe("oficial")
    const questions = form.secciones.flatMap((section) => section.preguntas)
    expect(questions.find((question) => question.clave === "descripcion")).toMatchObject({ nombre: "Resumen", tipo: "parrafo", ia_puede_leer: true })
    expect(vi.mocked(templateApi.saveTemplateForm).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(templateApi.importTemplateJson).mock.invocationCallOrder[0]!)
    expect(result.current.status).toBe("saved")
  })

  it("si el formulario nuevo no se puede guardar, no guarda la plantilla y muestra el motivo", async () => {
    vi.mocked(templateApi.getTemplateForm).mockResolvedValue({ formulario: { secciones: [] }, variables_sistema: [], tiene_documento: false })
    vi.mocked(templateApi.getTemplateAiPermissions).mockResolvedValue({ fields: [] })
    vi.mocked(templateApi.saveTemplateForm).mockRejectedValue(new ApiError("El formulario no es válido.", 422, { "formulario.secciones.0.preguntas.0.nombre": ["Escriba el nombre de la pregunta"] }))
    const { result } = await mount()
    act(() => result.current.renameField("f-descripcion", "Resumen"))

    await act(() => result.current.save())

    expect(templateApi.importTemplateJson).not.toHaveBeenCalled()
    expect(result.current.editing).toBe(true)
    expect(result.current.error).toBe("Escriba el nombre de la pregunta")
  })

  it("un cambio en el documento de Word marca cambios y al guardar se exporta y se sube después del formulario", async () => {
    vi.mocked(templateApi.getTemplateForm).mockResolvedValue({ formulario: { secciones: [] }, variables_sistema: [], tiene_documento: false })
    vi.mocked(templateApi.getTemplateAiPermissions).mockResolvedValue({ fields: [] })
    vi.mocked(templateApi.saveTemplateForm).mockResolvedValue({ message: "ok", formulario: { secciones: [] } })
    vi.mocked(templateApi.saveTemplateDocument).mockResolvedValue({ message: "Documento guardado.", campos: [] })
    const file = new Blob(["docx"])
    const exportDocument = vi.fn(async () => file)
    const { result } = await mount({ exportDocument })

    act(() => result.current.markDocumentChanged())
    expect(result.current.dirty).toBe(true)
    expect(result.current.status).toBe("unsaved")
    await act(() => result.current.save())

    expect(exportDocument).toHaveBeenCalledTimes(1)
    expect(templateApi.saveTemplateDocument).toHaveBeenCalledWith("oficial", file)
    expect(vi.mocked(templateApi.saveTemplateForm).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(templateApi.saveTemplateDocument).mock.invocationCallOrder[0]!)
    expect(vi.mocked(templateApi.saveTemplateDocument).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(templateApi.importTemplateJson).mock.invocationCallOrder[0]!)
  })

  it("si el documento de Word no se puede exportar, avisa y no guarda la plantilla", async () => {
    vi.mocked(templateApi.getTemplateForm).mockResolvedValue({ formulario: { secciones: [] }, variables_sistema: [], tiene_documento: false })
    vi.mocked(templateApi.getTemplateAiPermissions).mockResolvedValue({ fields: [] })
    vi.mocked(templateApi.saveTemplateForm).mockResolvedValue({ message: "ok", formulario: { secciones: [] } })
    const { result } = await mount({ exportDocument: vi.fn(async () => null) })
    act(() => result.current.markDocumentChanged())

    await act(() => result.current.save())

    expect(templateApi.saveTemplateDocument).not.toHaveBeenCalled()
    expect(templateApi.importTemplateJson).not.toHaveBeenCalled()
    expect(result.current.error).toBe("No se pudo leer el documento de Word. Abra «Documento» y vuelva a guardar")
    expect(result.current.editing).toBe(true)
  })

  it("sin cambios en el documento no lo exporta ni lo sube", async () => {
    vi.mocked(templateApi.getTemplateForm).mockResolvedValue({ formulario: { secciones: [] }, variables_sistema: [], tiene_documento: false })
    vi.mocked(templateApi.getTemplateAiPermissions).mockResolvedValue({ fields: [] })
    vi.mocked(templateApi.saveTemplateForm).mockResolvedValue({ message: "ok", formulario: { secciones: [] } })
    const exportDocument = vi.fn(async () => new Blob(["docx"]))
    const { result } = await mount({ exportDocument })
    act(() => result.current.renameField("f-descripcion", "Resumen"))

    await act(() => result.current.save())

    expect(exportDocument).not.toHaveBeenCalled()
    expect(templateApi.saveTemplateDocument).not.toHaveBeenCalled()
    expect(templateApi.importTemplateJson).toHaveBeenCalled()
  })

  it("con sílabos afectados espera la confirmación antes de guardar", async () => {
    const affected = { ...noImpact, affected: true, keep: 2 }
    vi.mocked(templateApi.getTemplateDraftImpact).mockResolvedValue(affected)
    const { result } = await mount()
    act(() => result.current.renameField("f-descripcion", "Resumen"))
    const body = result.current.payload()

    await act(() => result.current.save())
    expect(result.current.impact).toEqual(affected)
    expect(templateApi.importTemplateJson).not.toHaveBeenCalled()

    act(() => result.current.confirmImpact())
    await settle()
    expect(templateApi.importTemplateJson).toHaveBeenCalledWith("oficial", body)
    expect(result.current.impact).toBeNull()
  })

  it("la vista previa y la revisión envían el cuerpo del borrador", async () => {
    vi.mocked(templateApi.previewTemplateDraft).mockResolvedValue({ sheets: template.sections.slice(0, 1) } as never)
    vi.mocked(templateApi.checkTemplateDraft).mockResolvedValue({ problems: [{ path: "sections.1.fields.0.label", message: "Falta el nombre", blocking: true }] })
    const { result } = await mount()

    await act(() => vi.advanceTimersByTimeAsync(800))
    expect(templateApi.checkTemplateDraft).toHaveBeenCalledWith("oficial", result.current.payload())
    expect(result.current.problems).toEqual([{ path: "sections.1.fields.0.label", message: "Falta el nombre", blocking: true, target: "field", id: "f-descripcion" }])

    await act(() => result.current.togglePreview())
    expect(templateApi.previewTemplateDraft).toHaveBeenCalledWith("oficial", result.current.payload())
    expect(result.current.previewing).toBe(true)
    expect(result.current.shownSections).toEqual(template.sections.slice(0, 1))
  })

  it("agrega, duplica, mueve, cambia y quita campos y secciones", async () => {
    const { result } = await mount()
    let added: string | null = null
    act(() => { added = result.current.addField("s-descripcion") })
    expect(added).toMatch(/^nuevo-/)
    act(() => result.current.setFieldContent(added!, { type: "doc", content: [{ type: "paragraph" }] }))
    act(() => result.current.setFieldHelp(added!, "  Escriba aquí  "))
    act(() => result.current.setFieldLabelVisible(added!, false))
    act(() => result.current.setFieldFiller("f-descripcion", "institucional"))
    act(() => void result.current.duplicateField("f-objetivo_general"))
    act(() => result.current.moveFieldTo("f-objetivo_general", "s-descripcion", 0))
    act(() => result.current.removeField("f-formacion_docente"))
    act(() => result.current.renameSection("s-etica", "10. Ética"))
    act(() => void result.current.duplicateSection("s-revision"))
    const body = result.current.payload()
    const descripcion = body.sections.find((section) => section.key === "descripcion")!

    expect(body.new_fields).toEqual(["campo", "objetivo_general_2", "firmas_2"])
    expect(descripcion.fields.map((field) => field.key)).toEqual(["objetivo_general", "descripcion", "campo"])
    expect(descripcion.fields[2]).toEqual({ key: "campo", label: "", quien_llena: "carrera", content: { type: "doc", content: [{ type: "paragraph" }] }, label_in_document: false, help: "Escriba aquí" })
    expect(body.teacher_fields).not.toContain("descripcion")
    expect(body.sections.flatMap((section) => section.fields).map((field) => field.key)).not.toContain("formacion_docente")
    expect(body.sections.find((section) => section.key === "etica")!.title).toBe("10. Ética")
    expect(body.sections.map((section) => section.key).slice(-2)).toEqual(["revision", "revision_2"])
  })

  it("agrega un campo con sus datos iniciales en un solo paso de deshacer", async () => {
    const { result } = await mount()
    const before = JSON.stringify(result.current.payload())
    let added: string | null = null

    act(() => { added = result.current.addField("s-objetivos", 1, { quien_llena: "institucional" }) })
    const created = result.current.sections.find((section) => section.id === "s-objetivos")!.fields[1]!
    expect(created).toMatchObject({ id: added, label: "", quien_llena: "institucional" })
    expect(result.current.payload().teacher_fields).not.toContain(created.key)
    expect(result.current.payload().new_fields).toEqual([created.key])

    act(() => result.current.undo())
    expect(JSON.stringify(result.current.payload())).toBe(before)
    expect(result.current.canUndo).toBe(false)
  })

  it("escribir la ayuda o el nombre de un campo deja un paso por tanda, como un editor de texto", async () => {
    const { result } = await mount()
    const field = () => result.current.sections.flatMap((section) => section.fields).find((item) => item.id === "f-objetivo_general")!
    const type = (change: (text: string) => void, word: string): void => {
      for (let length = 1; length <= word.length; length += 1) act(() => change(word.slice(0, length)))
    }
    const help = (text: string): void => result.current.setFieldHelp("f-objetivo_general", text)
    const label = (text: string): void => result.current.renameField("f-objetivo_general", text)
    const original = field().label

    type(help, "Use verbos")
    type(label, "Objetivo")
    type(help, "Use verbos en infinitivo".slice(0, 12))
    act(() => vi.advanceTimersByTime(1100))
    type(help, "Use verbos en infinitivo")

    expect(field()).toMatchObject({ label: "Objetivo", help: "Use verbos en infinitivo" })
    act(() => result.current.undo())
    expect(field()).toMatchObject({ label: "Objetivo", help: "Use verbos e" })
    act(() => result.current.undo())
    expect(field()).toMatchObject({ label: "Objetivo", help: "Use verbos" })
    act(() => result.current.undo())
    expect(field()).toMatchObject({ label: original, help: "Use verbos" })
    act(() => result.current.undo())
    expect(field().label).toBe(original)
    expect(field().help).toBeUndefined()
    expect(result.current.canUndo).toBe(false)
  })

  it("mostrar u ocultar el nombre en el documento deja un solo paso de deshacer", async () => {
    const { result } = await mount()
    const before = JSON.stringify(result.current.payload())
    const field = () => result.current.sections.flatMap((section) => section.fields).find((item) => item.id === "f-objetivo_general")!

    act(() => result.current.setFieldLabelVisible("f-objetivo_general", false))
    expect(field().label_in_document).toBe(false)

    act(() => result.current.undo())
    expect(field().label_in_document).toBeUndefined()
    expect(JSON.stringify(result.current.payload())).toBe(before)
    expect(result.current.canUndo).toBe(false)
  })

  it("poner o quitar «Mostrar solo si» deja un solo paso de deshacer, también cuando la pregunta recibe su código", async () => {
    const options = [{ const: "o1", title: "Sí" }, { const: "o2", title: "No" }]
    const question: DocumentNode = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "¿Usa laboratorio? " }, { type: "response", attrs: { kind: "una", options, value: null } as never }] }] }
    const host = template.sections.find((section) => section.fields.length >= 2)!
    const withQuestion: Template = {
      ...template,
      sections: template.sections.map((section) => (section.id === host.id ? { ...section, fields: section.fields.map((field, index) => (index === 0 ? { ...field, content: question } : field)) } : section)),
    }
    const { result } = await mount({ template: withQuestion })
    const before = JSON.stringify(result.current.payload())
    const target = host.fields[1]!.id
    const field = () => result.current.sections.flatMap((section) => section.fields).find((item) => item.id === target)!
    const [source] = conditionSourcesBefore(result.current.sections, target)
    expect(source).toMatchObject({ id: null, field: host.fields[0]!.id })

    act(() => result.current.setFieldCondition(target, source!, ["o1"]))
    const shown = field().show_if
    expect(shown).toEqual({ response: expect.any(String), options: ["o1"] })
    act(() => result.current.setFieldCondition(target, null, []))
    expect(field().show_if).toBeNull()

    act(() => result.current.undo())
    expect(field().show_if).toEqual(shown)
    act(() => result.current.undo())
    expect(JSON.stringify(result.current.payload())).toBe(before)
    expect(result.current.canUndo).toBe(false)
  })

  it("poner una tabla en un campo deja un solo paso de deshacer, y en lugar de una pregunta reemplaza su contenido", async () => {
    const { result } = await mount()
    const before = JSON.stringify(result.current.payload())
    const field = () => result.current.sections.flatMap((section) => section.fields).find((item) => item.id === "f-descripcion")!
    expect(result.current.templateId).toBe("oficial")

    act(() => void result.current.applyTable(practices, field(), true))
    expect(field().content).toEqual({ type: "doc", content: [practicesNode] })
    expect(result.current.payload().block_changes).toEqual({ tabla_practicas: practices.definition })
    const first = fieldsOf(JSON.parse(before) as TemplateDraftPayload)
    const second = fieldsOf(result.current.payload())
    expect(Object.keys(second).filter((key) => first[key] !== second[key])).toEqual(["descripcion"])

    act(() => result.current.undo())
    expect(JSON.stringify(result.current.payload())).toBe(before)
    expect(result.current.canUndo).toBe(false)
  })

  it("sin reemplazar, la tabla se agrega después del contenido del campo, como en la hoja", async () => {
    const { result } = await mount()
    const field = () => result.current.sections.flatMap((section) => section.fields).find((item) => item.id === "f-descripcion")!
    const intro: DocumentNode = { type: "paragraph", content: [{ type: "text", text: "Prácticas del semestre" }] }
    act(() => result.current.setFieldContent("f-descripcion", { type: "doc", content: [intro] }))
    const written = JSON.stringify(result.current.payload())

    act(() => void result.current.applyTable(practices, field()))
    expect(field().content).toEqual({ type: "doc", content: [intro, practicesNode] })

    act(() => result.current.undo())
    expect(JSON.stringify(result.current.payload())).toBe(written)
  })
})
