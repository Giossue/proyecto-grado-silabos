import { readFileSync } from "node:fs"
import path from "node:path"
import { act, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client"
import * as templateApi from "@/api/template"
import type { TemplateDraftPayload, TemplatePayload } from "@/api/template"
import { settle } from "@/components/domain/configuration/templateBuilderTesting"
import { conditionSourcesBefore } from "@/components/domain/configuration/templateConditionSources"
import { formFromSections } from "@/components/domain/configuration/templateFormJson"
import { useTemplateDraft, type TemplateDraftOptions } from "@/components/domain/configuration/useTemplateDraft"
import { answerPurge } from "@/lib/purgeNotice"
import { purgeQuestion } from "@/state/shellDialogs"
import { setTemplateRuntime } from "@/lib/blocks/runtime"
import { toast } from "@/lib/toast"
import { layoutOf, styleDraftOf } from "@/lib/documentLayout"
import type { FieldResponsible } from "@/types/configuration"
import type { DocumentStyle, TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template")

type Template = NonNullable<TemplatePayload["template"]>
type OfficialField = { clave: string; etiqueta: string; quien_llena: FieldResponsible; contenido: Record<string, unknown>[]; ayuda?: string }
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
      ...(field.ayuda?.trim() ? { help: field.ayuda.trim() } : {}),
    })),
  })),
  teacher_fields: official.campos_docente,
})
const fieldsOf = (body: TemplateDraftPayload) => Object.fromEntries(body.sections.flatMap((section) => section.fields.map((field) => [field.key, JSON.stringify(field)])))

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
    vi.mocked(templateApi.saveTemplateForm).mockResolvedValue({ message: "ok", formulario: { secciones: [] } })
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

  it("si otra persona guardó antes pregunta; al cancelar sigue editando y al confirmar no vuelve a preguntar", async () => {
    const conflict = () => new ApiError("Cambió", 409, {}, { code: "cambio_simultaneo" })
    const answer = async (confirmed: boolean) => {
      await vi.waitFor(() => expect(purgeQuestion.value).not.toBeNull())
      act(() => answerPurge(confirmed))
    }
    vi.mocked(templateApi.saveTemplateForm).mockReset().mockRejectedValueOnce(conflict()).mockRejectedValueOnce(conflict()).mockRejectedValueOnce(new ApiError("Pierde campos", 409, {}, { option_bank: [{ field: "Descripción" }] })).mockResolvedValue({ message: "ok", formulario: { secciones: [] }, version: "v2" })
    const { result } = await mount()
    act(() => result.current.renameField("f-descripcion", "Resumen"))
    const save = async (confirmed: boolean) => {
      const saving = act(() => result.current.save())
      await answer(confirmed)
      await saving
    }
    await save(false)
    expect([result.current.editing, result.current.dirty, result.current.error]).toEqual([true, true, null])
    await save(true)
    expect(result.current.bankImpact).not.toBeNull()
    await act(() => result.current.save(true))
    expect(vi.mocked(templateApi.saveTemplateForm).mock.calls.map((call) => call[3])).toEqual([{}, {}, { reemplazar: true }, { reemplazar: true }])
    expect(result.current.editing).toBe(false)
  })

  it("al guardar un formulario cambiado lo guarda directo, sin consultar los sílabos afectados ni pedir confirmación", async () => {
    const onSaved = vi.fn()
    const { result } = await mount({ onSaved })
    act(() => result.current.renameField("f-descripcion", "Resumen"))
    const body = formFromSections(result.current.sections)

    await act(() => result.current.save())

    expect(Object.keys(templateApi)).not.toContain("getTemplateFormImpact")
    expect(result.current).not.toHaveProperty("impact")
    expect(templateApi.saveTemplateForm).toHaveBeenCalledExactlyOnceWith("oficial", body, false, {})
    expect(templateApi.saveTemplateDocument).not.toHaveBeenCalled()
    expect(onSaved).toHaveBeenCalledTimes(1)
    expect(result.current.editing).toBe(false)
    expect(result.current.status).toBe("saved")
  })

  it("«La IA puede leerla» es de la sección: se guarda con la plantilla y se deshace en un paso", async () => {
    const { result } = await mount()
    const reads = () => result.current.sections.map((section) => section.ai_reads !== false)
    expect(reads()).not.toContain(false)

    act(() => result.current.setSectionAiReads(result.current.sections[0]!.id, false))
    expect(reads()[0]).toBe(false)
    act(() => result.current.undo())
    expect(reads()).not.toContain(false)
    act(() => result.current.redo())

    await act(() => result.current.save())
    const [, form] = vi.mocked(templateApi.saveTemplateForm).mock.calls[0]!
    expect(form.secciones.map((section) => section.ia_puede_leer)).toEqual(form.secciones.map((_, index) => index !== 0))
  })

  it("el texto inicial de una pregunta se guarda en el formulario", async () => {
    vi.mocked(templateApi.getTemplateForm).mockResolvedValue({ formulario: { secciones: [] }, variables_sistema: [], tiene_documento: false })
    vi.mocked(templateApi.saveTemplateForm).mockResolvedValue({ message: "ok", formulario: { secciones: [] } })
    const { result } = await mount()
    const texto_inicial: DocumentNode = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "El código de ética" }] }] }
    act(() => result.current.setFieldInitialText("f-descripcion", texto_inicial))
    expect(result.current.status).toBe("unsaved")

    await act(() => result.current.save())

    const [, form] = vi.mocked(templateApi.saveTemplateForm).mock.calls[0]!
    expect(form.secciones.flatMap((section) => section.preguntas).find((question) => question.clave === "descripcion")).toMatchObject({ ajustes: { texto_inicial } })
  })

  it("si el formulario no se puede guardar, sigue editando y muestra el motivo", async () => {
    vi.mocked(templateApi.getTemplateForm).mockResolvedValue({ formulario: { secciones: [] }, variables_sistema: [], tiene_documento: false })
    vi.mocked(templateApi.saveTemplateForm).mockRejectedValue(new ApiError("El formulario no es válido.", 422, { "formulario.secciones.0.preguntas.0.nombre": ["Escriba el nombre de la pregunta"] }))
    const { result } = await mount()
    act(() => result.current.renameField("f-descripcion", "Resumen"))

    await act(() => result.current.save())

    expect(result.current.editing).toBe(true)
    expect(result.current.error).toBe("Escriba el nombre de la pregunta")
  })

  it("un cambio en el documento de Word marca cambios y al guardar se exporta y se sube junto con el formulario, en un solo envío", async () => {
    vi.mocked(templateApi.getTemplateForm).mockResolvedValue({ formulario: { secciones: [] }, variables_sistema: [], tiene_documento: false })
    vi.mocked(templateApi.saveTemplateForm).mockResolvedValue({ message: "ok", formulario: { secciones: [] } })
    vi.mocked(templateApi.saveTemplateDocument).mockResolvedValue({ message: "Documento guardado.", campos: [], avisos: [], formulario_cambiado: false })
    const file = new Blob(["docx"])
    const exportDocument = vi.fn(async () => file)
    const { result } = await mount({ exportDocument })

    act(() => result.current.markDocumentChanged())
    expect(result.current.dirty).toBe(true)
    expect(result.current.status).toBe("unsaved")
    await act(() => result.current.save())

    expect(exportDocument).toHaveBeenCalledTimes(1)
    expect(templateApi.saveTemplateDocument).toHaveBeenCalledExactlyOnceWith("oficial", file, undefined, formFromSections(result.current.sections), false, {})
    expect(templateApi.saveTemplateForm).not.toHaveBeenCalled()
  })

  it("al guardar el documento manda la clave de la hoja abierta y muestra cada aviso del servidor", async () => {
    const avisos = ["La tabla «Unidades» de la hoja ya no coincide con el Formulario: su texto fijo no se alineó", "No se pudo copiar al Formulario la alineación de la hoja: vuelva a abrir «Editar documento» y guarde"]
    vi.mocked(templateApi.saveTemplateDocument).mockResolvedValue({ message: "Documento guardado.", campos: [], avisos, formulario_cambiado: true })
    const warned = vi.spyOn(toast, "warning")
    const saved = vi.spyOn(toast, "success")
    const onSaved = vi.fn()
    const file = new Blob(["docx"])
    const { result } = await mount({ exportDocument: vi.fn(async () => file), documentKey: () => "hoja-1", onSaved })
    act(() => result.current.markDocumentChanged())

    await act(() => result.current.save())

    expect(templateApi.saveTemplateDocument).toHaveBeenCalledExactlyOnceWith("oficial", file, "hoja-1", expect.objectContaining({ secciones: expect.any(Array) }), false, {})
    expect(warned.mock.calls.map(([message]) => message)).toEqual(avisos)
    expect(saved).toHaveBeenCalledWith("Plantilla guardada")
    expect(onSaved).toHaveBeenCalledOnce()
    expect(result.current.editing).toBe(false)
  })

  it("si el documento de Word no se puede exportar, avisa, no guarda nada y sigue editando", async () => {
    vi.mocked(templateApi.getTemplateForm).mockResolvedValue({ formulario: { secciones: [] }, variables_sistema: [], tiene_documento: false })
    vi.mocked(templateApi.saveTemplateForm).mockResolvedValue({ message: "ok", formulario: { secciones: [] } })
    const { result } = await mount({ exportDocument: vi.fn(async () => null) })
    act(() => result.current.renameField("f-descripcion", "Resumen"))
    act(() => result.current.markDocumentChanged())

    await act(() => result.current.save())

    expect(templateApi.saveTemplateDocument).not.toHaveBeenCalled()
    expect(templateApi.saveTemplateForm).not.toHaveBeenCalled()
    expect(result.current.error).toBe("No se pudo leer el documento de Word. Abra «Editar documento» y vuelva a guardar")
    expect(result.current.editing).toBe(true)
  })

  it("sin cambios en el documento no lo exporta ni lo sube", async () => {
    vi.mocked(templateApi.getTemplateForm).mockResolvedValue({ formulario: { secciones: [] }, variables_sistema: [], tiene_documento: false })
    vi.mocked(templateApi.saveTemplateForm).mockResolvedValue({ message: "ok", formulario: { secciones: [] } })
    const exportDocument = vi.fn(async () => new Blob(["docx"]))
    const { result } = await mount({ exportDocument })
    act(() => result.current.renameField("f-descripcion", "Resumen"))

    await act(() => result.current.save())

    expect(exportDocument).not.toHaveBeenCalled()
    expect(templateApi.saveTemplateDocument).not.toHaveBeenCalled()
    expect(templateApi.saveTemplateForm).toHaveBeenCalled()
  })

  it("si el servidor rechaza el documento de Word guardado junto con el formulario, sigue editando y muestra el motivo", async () => {
    vi.mocked(templateApi.saveTemplateDocument).mockRejectedValue(new ApiError("Datos inválidos", 422, { documento: ["El campo «Tema» no existe en el formulario ni en los datos del sistema"] }))
    const { result } = await mount({ exportDocument: vi.fn(async () => new Blob(["docx"])) })
    act(() => result.current.markDocumentChanged())

    await act(() => result.current.save())

    expect(templateApi.saveTemplateForm).not.toHaveBeenCalled()
    expect(result.current.error).toBe("El campo «Tema» no existe en el formulario ni en los datos del sistema")
    expect(result.current.editing).toBe(true)
  })

  it("deshacer hasta lo guardado quita el aviso de cambios, salvo que ese guardado no haya llegado al servidor", async () => {
    vi.mocked(templateApi.saveTemplateDocument).mockRejectedValue(new ApiError("Sin conexión", 503, {}))
    const { result } = await mount({ exportDocument: vi.fn(async () => new Blob(["docx"])) })
    act(() => result.current.markDocumentChanged())
    act(() => result.current.markDocumentRestored())
    expect(result.current.dirty).toBe(false)

    act(() => result.current.markDocumentChanged())
    await act(() => result.current.save())
    act(() => result.current.markDocumentRestored())
    expect(result.current.dirty).toBe(true)
  })

  it("si el guardado pedido en la hoja no llega a enviarse, deshacer no quita el aviso de cambios", async () => {
    const { result } = await mount({ exportDocument: vi.fn(async () => new Blob(["docx"])) })
    act(() => result.current.markDocumentChanged())
    act(() => result.current.markDocumentSaving())
    act(() => result.current.markDocumentRestored())
    expect(result.current.dirty).toBe(true)
  })

  it("lo que se escribe en la hoja mientras se recarga la plantilla guardada sigue contando como cambio", async () => {
    vi.mocked(templateApi.saveTemplateDocument).mockResolvedValue({ message: "Documento guardado.", campos: [], avisos: [], formulario_cambiado: false })
    const options = { exportDocument: vi.fn(async () => new Blob(["docx"])) }
    const { result, rerender } = await mount(options)
    act(() => result.current.markDocumentChanged())
    await act(() => result.current.save())
    rerender({ template: { ...template }, ...options })
    act(() => result.current.start())
    expect(result.current.dirty).toBe(false)

    act(() => result.current.markDocumentChanged())
    await act(() => result.current.save())
    act(() => result.current.markDocumentChanged())
    rerender({ template: { ...template }, ...options })
    act(() => result.current.start())
    expect(result.current.dirty).toBe(true)
  })

  it("la vista previa no pide nada al servidor", async () => {
    const { result } = await mount()

    act(() => result.current.togglePreview())
    expect(result.current.previewing).toBe(true)
    expect(result.current.editable).toBe(false)
    expect(templateApi.previewTemplateForm).not.toHaveBeenCalled()
    act(() => result.current.togglePreview())
    expect(result.current.previewing).toBe(false)
  })

  it("agrega, duplica, mueve, cambia y quita campos y secciones", async () => {
    const { result } = await mount()
    let added: string | null = null
    act(() => { added = result.current.addField("s-descripcion") })
    expect(added).toMatch(/^nuevo-/)
    act(() => result.current.setFieldContent(added!, { type: "doc", content: [{ type: "paragraph" }] }))
    act(() => result.current.setFieldHelp(added!, "  Escriba aquí  "))
    act(() => result.current.setFieldFiller("f-descripcion", "institucional"))
    act(() => void result.current.duplicateField("f-objetivo_general"))
    act(() => result.current.moveFieldTo("f-objetivo_general", "s-descripcion", 0))
    act(() => result.current.removeField("f-formacion_docente"))
    act(() => result.current.renameSection("s-etica", "10. Ética"))
    act(() => void result.current.duplicateSection("s-revision"))
    const body = result.current.payload()
    const descripcion = body.sections.find((section) => section.key === "descripcion")!

    expect(body.new_fields).toEqual(["pregunta", "objetivo_general_2", "firmas_2"])
    expect(descripcion.fields.map((field) => field.key)).toEqual(["objetivo_general", "descripcion", "pregunta"])
    expect(descripcion.fields[2]).toEqual({ key: "pregunta", label: "", quien_llena: "carrera", content: { type: "doc", content: [{ type: "paragraph" }] }, help: "Escriba aquí" })
    expect(body.teacher_fields).not.toContain("descripcion")
    expect(body.sections.flatMap((section) => section.fields).map((field) => field.key)).not.toContain("formacion_docente")
    expect(body.sections.find((section) => section.key === "etica")!.title).toBe("10. Ética")
    expect(body.sections.map((section) => section.key).slice(-2)).toEqual(["revision", "revision_2"])
  })

  it("duplicar una sección deja sus preguntas condicionadas atadas a las preguntas de la copia", async () => {
    const asks: DocumentNode = { type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "una", id: "usa_lab", options: [{ const: "o1", title: "Sí" }, { const: "o2", title: "No" }], value: null } as never }] }] }
    const plain: DocumentNode = { type: "doc", content: [{ type: "paragraph" }] }
    const linked: Template = {
      id: "t1", name: "Plantilla", description: null, titleBlock: { text: "SÍLABO" },
      sections: [
        { id: "s1", key: "uno", title: "Uno", orientation: "portrait", fields: [
          { id: "f1", key: "laboratorio", label: "Laboratorio", quien_llena: "carrera", content: asks },
          { id: "f2", key: "cual", label: "Cuál", quien_llena: "carrera", content: plain, show_if: { response: "usa_lab", options: ["o1"] } },
          { id: "f4", key: "varias", label: "Varias", quien_llena: "carrera", content: plain, show_if: { response: "sistema:horas_practicas", options: [], union: "y", rules: [{ response: "sistema:horas_practicas", test: "mayor", value: "0" }, { response: "usa_lab", test: "es", options: ["o1"] }] } },
        ] },
        { id: "s2", key: "dos", title: "Dos", orientation: "portrait", fields: [{ id: "f3", key: "otra", label: "Otra", quien_llena: "carrera", content: plain, show_if: { response: "usa_lab", options: ["o2"] } }] },
      ],
    }
    const { result } = await mount({ template: linked })
    act(() => void result.current.duplicateSection("s1"))
    const [original, copy, other] = result.current.payload().sections
    const copied = (copy!.fields[0]!.content.content![0]!.content![0]!.attrs as { id: string }).id

    expect(copy!.title).toBe("Uno (copia)")
    expect(copied).toMatch(/^r_[a-z0-9]+$/)
    expect(copy!.fields[1]!.show_if).toEqual({ response: copied, options: ["o1"] })
    expect(copy!.fields[2]!.show_if).toEqual({ response: "sistema:horas_practicas", options: [], union: "y", rules: [{ response: "sistema:horas_practicas", test: "mayor", value: "0" }, { response: copied, test: "es", options: ["o1"] }] })
    expect(original!.fields[1]!.show_if).toEqual({ response: "usa_lab", options: ["o1"] })
    expect(other!.fields[0]!.show_if).toEqual({ response: "usa_lab", options: ["o2"] })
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
})
