import type { ReactNode } from "react"
import { act, fireEvent, render } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as templateApi from "@/api/template"
import type { TemplateDraftPayload, TemplatePayload } from "@/api/template"
import { body, settle, undoShortcut } from "@/components/domain/configuration/templateBuilderTesting"
import { TemplateFormBuilder } from "@/components/domain/configuration/TemplateFormBuilder"
import { draftPayload } from "@/components/domain/configuration/templateDraftState"
import { buttonIn, card, cardButton, changedFields, chooseInCardMenu, confirmRemove, mountForm, officialTemplate, openCardMenu, openMenu, pick, removeDialog, sectionCard, typeIn } from "@/components/domain/configuration/templateFormTesting"
import { setTemplateRuntime, templateRuntime } from "@/lib/blocks/runtime"
import { templateEditorState } from "@/state/templateEditor"
import { layoutOf, styleDraftOf } from "@/lib/documentLayout"
import { createWrapper } from "@/test/render"
import { toast } from "@/lib/toast"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template")
const wordEditor = vi.hoisted(() => ({ props: null as null | { templateId: string; fields: Array<{ clave: string; nombre: string }>; disabled?: boolean; onChange: () => void; onSave?: () => void; onBack?: (place: HTMLElement | "broken" | null) => void } }))
vi.mock("@/components/domain/configuration/TemplateWordEditor", () => ({
  default: function WordEditorDouble(props: NonNullable<typeof wordEditor.props> & { handleRef?: { current: { exportDocument: () => Promise<Blob | null> } | null } }) {
    wordEditor.props = props
    if (props.handleRef) props.handleRef.current = { exportDocument: async () => new Blob(["docx"]) }
    return <div data-word-double>{props.fields.map((field) => field.nombre).join("|")}</div>
  },
}))
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

type Template = NonNullable<TemplatePayload["template"]>

const untouched = (template: Template): TemplateDraftPayload =>
  draftPayload({ sections: template.sections, title: template.titleBlock.text, layout: layoutOf(template.layout), style: styleDraftOf(templateRuntime().definition?.document), variables: null, presets: null }, template.titleBlock.text)
const fieldOf = (payload: TemplateDraftPayload, key: string) => payload.sections.flatMap((section) => section.fields).find((field) => field.key === key)
const keysOf = (payload: TemplateDraftPayload, section: string): string[] => payload.sections.find((item) => item.key === section)!.fields.map((field) => field.key)
const typeOf = (id: string): string => card(id).querySelector("[data-card-type]")?.textContent!.trim() ?? card(id).getAttribute("data-card-kind")!
const shownFields = (template: Template) => template.sections.flatMap((section) => section.fields).filter((field) => field.quien_llena !== "institucional")
const topBar = (): HTMLElement => body().querySelector<HTMLElement>("[data-form-topbar]")!
const openDocument = async (): Promise<void> => {
  await pick(buttonIn(topBar(), "Editar documento")!)
  await settle()
}
const backFromDocument = async (): Promise<void> => {
  const frame = document.createElement("iframe")
  body().append(frame)
  const place = frame.contentDocument!.body.appendChild(frame.contentDocument!.createElement("ul"))
  act(() => wordEditor.props!.onBack!(place))
  expect(place.textContent).toBe("Volver")
  fireEvent.click(place.querySelector("a")!)
  await settle()
  act(() => wordEditor.props!.onBack!(null))
  frame.remove()
}
const status = (): string => body().querySelector("[data-save-status]")!.textContent!.trim()
const menuItem = (text: string): HTMLElement | undefined =>
  [...body().querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]')].find((item) => item.textContent?.trim() === text)
const chooseInMenu = async (text: string): Promise<void> => {
  const item = menuItem(text)
  expect(item, text).toBeTruthy()
  fireEvent.click(item!)
  await settle()
}

const EARLIER = "anterior"
const OFFICIAL_KINDS: Record<string, string> = {
  asignatura: EARLIER,
  nombre_campus: "Elegir una",
  correquisitos_asignatura: EARLIER,
  formacion_docente: "Párrafo",
  descripcion: "Párrafo",
  objetivo_general: "Párrafo",
  objetivos_especificos: EARLIER,
  resultados_aprendizaje: EARLIER,
  habilidades_blandas: "Párrafo",
  unidades: EARLIER,
  metodologia: "Párrafo",
  tecnicas_ensenanza: "Párrafo",
  recursos_medios: "Párrafo",
  herramientas_tic: "Párrafo",
  ambientes_aprendizaje: "Párrafo",
  contribucion_perfil: EARLIER,
  conducta_etica: EARLIER,
  bibliografia: EARLIER,
  bibliografia_complementaria: EARLIER,
}

describe("TemplateFormBuilder", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
    vi.mocked(templateApi.getTemplateDraftImpact).mockResolvedValue({ affected: false, in_progress: 0, keep: 0, lose: 0, back_to_draft: 0, careers: [] })
    vi.mocked(templateApi.importTemplateJson).mockResolvedValue({ message: "ok" })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("muestra las secciones y los campos de la plantilla oficial en tarjetas, en su orden", async () => {
    const template = officialTemplate()
    await mountForm({ template })

    const sections = [...body().querySelectorAll<HTMLElement>("[data-section-card]")]
    expect(sections.map((section) => section.getAttribute("data-section-card"))).toEqual(template.sections.map((section) => section.id))
    expect(sections.map((section) => section.querySelector<HTMLInputElement>("[data-section-title]")!.value)).toEqual(template.sections.map((section) => section.title))
    const cards = [...body().querySelectorAll<HTMLElement>("[data-field-card]")]
    expect(cards.map((item) => item.getAttribute("data-field-card"))).toEqual(shownFields(template).map((field) => field.id))
    expect(cards.map((item) => item.querySelector<HTMLInputElement>("[data-card-name]")?.value ?? item.querySelector("p")!.textContent)).toEqual(shownFields(template).map((field) => field.label || "Sin nombre"))
    expect(body().querySelector("[data-sheet]")).toBeNull()
  })

  it("deduce el tipo de cada pregunta oficial y separa las del formato anterior", async () => {
    const template = officialTemplate()
    await mountForm({ template })

    const found = Object.fromEntries(shownFields(template).map((field) => [field.key, typeOf(field.id)]))
    expect(found).toEqual(OFFICIAL_KINDS)
    expect(card("f-nombre_campus").querySelector("[data-card-options]")).not.toBeNull()
  })

  it("cada campo dice qué es: la sección, la pregunta, su tipo, sus opciones y la ayuda", async () => {
    await mountForm({ template: officialTemplate() })
    const labels = (root: HTMLElement) => [...root.querySelectorAll('[data-slot="field-label"]')].map((label) => label.textContent)
    expect(labels(sectionCard("s-identificacion"))).toEqual(["Nombre de la sección*(obligatorio)"])
    expect(labels(card("f-nombre_campus"))).toEqual(["Nombre*(obligatorio)", "Tipo de respuesta", "Opciones"])
    await chooseInCardMenu("f-descripcion", "Ayuda para el docente")
    expect(labels(card("f-descripcion"))).toEqual(["Nombre*(obligatorio)", "Tipo de respuesta", "Ayuda para el docente*(obligatorio)"])
    expect(card("f-nombre_campus").querySelector<HTMLInputElement>("[data-card-name]")!.labels![0]!.textContent).toContain("Nombre")
  })

  it("nombre, ayuda, «Obligatoria», duplicar, borrar y deshacer cambian solo esa tarjeta", async () => {
    const template = officialTemplate()
    const { payload } = await mountForm({ template })
    const base = payload()

    await typeIn(card("f-descripcion").querySelector("[data-card-name]"), "Descripción de la asignatura")
    expect(changedFields(base, payload())).toEqual(["descripcion"])
    expect(fieldOf(payload(), "descripcion")!.label).toBe("Descripción de la asignatura")

    await chooseInCardMenu("f-descripcion", "Ayuda para el docente")
    await typeIn(card("f-descripcion").querySelector("[data-card-help]"), "Resuma la asignatura")
    expect(changedFields(base, payload())).toEqual(["descripcion"])
    expect(fieldOf(payload(), "descripcion")!.help).toBe("Resuma la asignatura")

    await chooseInCardMenu("f-objetivo_general", "Obligatoria")
    expect(changedFields(base, payload())).toEqual(["descripcion", "objetivo_general"])
    const optional = fieldOf(payload(), "objetivo_general")!.content.content![0]!.content![0]!
    expect(optional.type).toBe("response")
    expect(optional.attrs).toMatchObject({ kind: "texto", required: false, format: true })
    await chooseInCardMenu("f-objetivo_general", "Obligatoria")
    expect(changedFields(base, payload())).toEqual(["descripcion"])

    await chooseInCardMenu("f-metodologia", "Duplicar")
    const after = payload()
    expect(keysOf(after, "metodologia").length).toBe(keysOf(base, "metodologia").length + 1)
    expect(keysOf(after, "metodologia")[1]).not.toBe("metodologia")
    expect(changedFields(base, after).sort()).toEqual(["descripcion", keysOf(after, "metodologia")[1]].sort())

    await chooseInCardMenu("f-recursos_medios", "Eliminar")
    expect(removeDialog()!.textContent).toContain("¿Eliminar la pregunta «7.3 Recursos y medios didácticos»?")
    await pick(buttonIn(removeDialog()!, "Cancelar")!)
    expect(removeDialog()).toBeNull()
    expect(fieldOf(payload(), "recursos_medios")).toBeDefined()
    await chooseInCardMenu("f-recursos_medios", "Eliminar")
    await confirmRemove()
    expect(fieldOf(payload(), "recursos_medios")).toBeUndefined()
    expect(changedFields(after, payload())).toEqual(["recursos_medios"])
    const [message, options] = vi.mocked(toast.success).mock.calls.at(-1)!
    expect(message).toBe("Pregunta eliminada")
    const action = (options as { action: { label: string; onClick: () => void } }).action
    expect(action.label).toBe("Deshacer")
    act(() => action.onClick())
    await settle()
    expect(JSON.stringify(payload())).toBe(JSON.stringify(after))
  })

  it("«Subir», «Bajar» y «Mover a otra sección» cambian el orden sin tocar el contenido", async () => {
    const template = officialTemplate()
    const { payload } = await mountForm({ template })
    const base = payload()

    await pick(card("f-tecnicas_ensenanza").querySelector("[data-move-up]")!)
    expect(keysOf(payload(), "metodologia").slice(0, 2)).toEqual(["tecnicas_ensenanza", "metodologia"])

    await openMenu(card("f-tecnicas_ensenanza").querySelector("[data-move-section]"))
    await chooseInMenu("2. Descripción de la asignatura")
    expect(keysOf(payload(), "descripcion")).toEqual(["descripcion", "tecnicas_ensenanza"])
    expect(fieldOf(payload(), "tecnicas_ensenanza")).toEqual(fieldOf(base, "tecnicas_ensenanza"))
  })

  it("«Guardar» muestra su estado y pasa por los sílabos afectados", async () => {
    let finish: (value: { message: string }) => void = () => {}
    vi.mocked(templateApi.importTemplateJson).mockReturnValue(new Promise((resolve) => { finish = resolve }))
    vi.mocked(templateApi.getTemplateDraftImpact).mockResolvedValue({ affected: true, in_progress: 1, keep: 2, lose: 0, back_to_draft: 0, careers: [] })
    const template = namedTemplate()
    const { payload, onChanged } = await mountForm({ template })
    expect(status()).toBe("Guardado")

    await typeIn(card("f-descripcion").querySelector("[data-card-name]"), "Resumen")
    expect(status()).toBe("Cambios sin guardar")

    await pick(buttonIn(topBar(), "Guardar")!)
    expect(body().querySelector('[role="dialog"]')!.textContent).toContain("Sílabos afectados")
    expect(templateApi.importTemplateJson).not.toHaveBeenCalled()
    await pick(buttonIn(body().querySelector('[role="dialog"]')!, "Guardar")!)
    expect(status()).toBe("Guardando…")
    expect(vi.mocked(templateApi.importTemplateJson).mock.calls[0]![1]).toEqual(payload())

    await act(async () => finish({ message: "ok" }))
    await settle()
    expect(status()).toBe("Guardado")
    expect(onChanged).toHaveBeenCalled()
  })

  it("cada tarjeta cuenta sus problemas antes de guardar", async () => {
    vi.mocked(templateApi.checkTemplateDraft).mockResolvedValue({ problems: [{ path: "sections.1.fields.0.content", message: "Falta el texto.", blocking: true }, { path: "sections.1.fields.0.label", message: "Falta el nombre.", blocking: true }] })
    const template = officialTemplate()
    await mountForm({ template })

    await typeIn(card("f-descripcion").querySelector("[data-card-name]"), "")
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
    await settle()

    expect(card("f-descripcion").querySelector("[data-card-problems]")!.textContent).toContain("2 problemas")
    expect(card("f-descripcion").textContent).toContain("Falta el nombre.")
    expect(card("f-objetivo_general").querySelector("[data-card-problems]")).toBeNull()
  })

  it("«Ver como docente» y «Guardar» van solo en «Formulario»: la hoja se guarda desde su propio editor, y «Guardar» vuelve si el guardado falla", async () => {
    vi.mocked(templateApi.getTemplateForm).mockResolvedValue({ formulario: { secciones: [] }, variables_sistema: [], tiene_documento: false })
    vi.mocked(templateApi.getTemplateAiPermissions).mockResolvedValue({ fields: [] })
    const view = render(<TemplateFormBuilder template={namedTemplate()} onChanged={vi.fn()} teacherAction={<button type="button">Ver como docente</button>} />, { wrapper: createWrapper() })
    const names = (): string[] => [...topBar().querySelectorAll<HTMLElement>('[role="group"] button')].map((button) => button.textContent!.trim())
    await settle()
    expect(names()).toEqual(["Ver como docente", "Editar documento", "Guardar"])

    await openDocument()
    expect(topBar()).toBeNull()
    const documentView = body().querySelector<HTMLElement>("[data-document-view]")!
    const double = body().querySelector("[data-word-double]")
    expect(documentView.hasAttribute("inert")).toBe(false)

    vi.mocked(templateApi.saveTemplateForm).mockRejectedValueOnce(new Error("sin red"))
    act(() => wordEditor.props!.onChange())
    act(() => wordEditor.props!.onSave!())
    await settle()
    expect(names()).toEqual(["Guardar"])

    await pick(buttonIn(topBar(), "Volver")!)
    expect(body().querySelectorAll("[data-field-card]").length).toBeGreaterThan(0)
    expect(documentView.hasAttribute("inert")).toBe(true)
    expect(body().querySelector("[data-word-double]")).toBe(double)
    view.unmount()
  })

  it("«Editar documento» abre la hoja a pantalla completa, sin la barra; «Volver», dentro de ella, regresa al formulario", async () => {
    vi.mocked(templateApi.getTemplateForm).mockResolvedValue({ formulario: { secciones: [] }, variables_sistema: [], tiene_documento: false })
    vi.mocked(templateApi.getTemplateAiPermissions).mockResolvedValue({ fields: [] })
    const onLeave = vi.fn()
    const view = render(<TemplateFormBuilder template={namedTemplate()} onChanged={vi.fn()} onLeave={onLeave} />, { wrapper: createWrapper() })
    await settle()
    await openDocument()
    const documentView = body().querySelector<HTMLElement>("[data-document-view]")!
    expect(topBar()).toBeNull()
    expect(documentView.classList.contains("fixed")).toBe(true)
    expect(documentView.classList.contains("inset-0")).toBe(true)
    expect(templateEditorState.documentOpen.value).toBe(true)

    await backFromDocument()
    expect(templateEditorState.documentOpen.value).toBe(false)
    expect(onLeave).not.toHaveBeenCalled()
    expect(documentView.hasAttribute("inert")).toBe(true)
    expect(buttonIn(topBar(), "Editar documento")).toBeTruthy()
    view.unmount()
  })

  it("si la hoja no abre, queda la barra con «Volver» al formulario", async () => {
    vi.mocked(templateApi.getTemplateForm).mockResolvedValue({ formulario: { secciones: [] }, variables_sistema: [], tiene_documento: false })
    vi.mocked(templateApi.getTemplateAiPermissions).mockResolvedValue({ fields: [] })
    const onLeave = vi.fn()
    const view = render(<TemplateFormBuilder template={namedTemplate()} onChanged={vi.fn()} onLeave={onLeave} startView="documento" />, { wrapper: createWrapper() })
    await settle()
    act(() => wordEditor.props!.onBack!("broken"))

    await pick(buttonIn(topBar(), "Volver")!)
    expect(onLeave).not.toHaveBeenCalled()
    expect(body().querySelectorAll("[data-field-card]").length).toBeGreaterThan(0)
    view.unmount()
  })

  it("sin tocar nada envía la plantilla oficial byte a byte; editar una tarjeta cambia solo ese campo", async () => {
    const template = officialTemplate()
    const { payload } = await mountForm({ template })

    await pick(card("f-nombre_campus"))
    await pick(sectionCard("s-bibliografia"))
    await openCardMenu("f-descripcion")
    fireEvent.keyDown(body().querySelector('[role="menu"]')!, { key: "Escape" })
    await settle()
    expect(JSON.stringify(payload())).toBe(JSON.stringify(untouched(template)))

    await typeIn(card("f-nombre_campus").querySelector('[aria-label="Opción 2"]'), "Laguacoto (Guaranda)")
    expect(changedFields(untouched(template), payload())).toEqual(["nombre_campus"])
  })

  const namedTemplate = () => {
    const official = officialTemplate()
    return { ...official, sections: official.sections.map((section) => ({ ...section, title: section.title || section.key, fields: section.fields.map((field) => ({ ...field, label: field.label || field.key })) })) }
  }

  it("después de guardar, al llegar la plantilla guardada sigue editando, tenga o no «onLeave»", async () => {
    for (const withLeave of [true, false]) {
      const template = namedTemplate()
      const onLeave = vi.fn()
      const props = { template, onChanged: vi.fn(), ...(withLeave ? { onLeave } : {}) }
      const view = render(<TemplateFormBuilder {...props} />, { wrapper: createWrapper() })
      await settle()
      await typeIn(card("f-descripcion").querySelector("[data-card-name]"), "Resumen")
      await pick(buttonIn(topBar(), "Guardar")!)
      expect(templateApi.importTemplateJson).toHaveBeenCalled()
      expect(onLeave).not.toHaveBeenCalled()

      view.rerender(<TemplateFormBuilder {...props} template={{ ...template, titleBlock: { text: "GUARDADA" } }} />)
      await settle()

      expect(onLeave).not.toHaveBeenCalled()
      expect(status()).toBe("Guardado")
      expect(card("f-descripcion").querySelector<HTMLInputElement>("[data-card-name]")!.disabled).toBe(false)
      view.unmount()
      vi.mocked(templateApi.importTemplateJson).mockClear()
    }
  })

  it("la pestaña «Documento» abre el editor de Word con las preguntas y los datos del sistema para insertar; un cambio marca cambios, y «Guardar» (también el de la hoja) sube el .docx", async () => {
    vi.mocked(templateApi.getTemplateForm).mockResolvedValue({ formulario: { secciones: [] }, variables_sistema: [], tiene_documento: false })
    vi.mocked(templateApi.getTemplateAiPermissions).mockResolvedValue({ fields: [] })
    vi.mocked(templateApi.saveTemplateForm).mockResolvedValue({ message: "ok", formulario: { secciones: [] } })
    vi.mocked(templateApi.saveTemplateDocument).mockResolvedValue({ message: "Documento guardado.", campos: [] })
    const view = render(<TemplateFormBuilder template={namedTemplate()} onChanged={vi.fn()} variables={[{ key: "nombre_docente", label: "Nombre del docente", sample: "" }]} />, { wrapper: createWrapper() })
    await settle()

    await openDocument()

    expect(body().querySelector("[data-template-document]")).toBeTruthy()
    expect(wordEditor.props!.templateId).toBe("oficial")
    expect(wordEditor.props!.fields).toEqual(expect.arrayContaining([
      { clave: "formulario:descripcion", nombre: "Descripción", seccion: expect.any(String) },
      { clave: "sistema:nombre_docente", nombre: "Nombre del docente" },
    ]))
    expect(status()).toBe("Guardado")

    act(() => wordEditor.props!.onSave!())
    await settle()
    expect(templateApi.saveTemplateDocument).not.toHaveBeenCalled()

    act(() => wordEditor.props!.onChange())
    expect(status()).toBe("Cambios sin guardar")
    act(() => wordEditor.props!.onSave!())
    await settle()

    expect(templateApi.saveTemplateDocument).toHaveBeenCalledWith("oficial", expect.any(Blob))
    view.unmount()
  })

  it("después de guardar vuelve a editar aunque la recarga traiga la misma plantilla, sin mostrar el menú mientras tanto", async () => {
    const props = { template: namedTemplate(), onChanged: vi.fn(), loadedAt: 1 }
    const view = render(<TemplateFormBuilder {...props} />, { wrapper: createWrapper() })
    await settle()
    expect(templateEditorState.open.value).toBe(true)
    await typeIn(card("f-descripcion").querySelector("[data-card-name]"), "Resumen")
    const closed: boolean[] = []
    const stopWatching = templateEditorState.open.subscribe(() => {
      if (!templateEditorState.open.value) closed.push(true)
    })

    await pick(buttonIn(topBar(), "Guardar")!)

    expect(templateApi.importTemplateJson).toHaveBeenCalled()
    expect(props.onChanged).toHaveBeenCalledTimes(1)
    expect(templateEditorState.open.value).toBe(true)

    view.rerender(<TemplateFormBuilder {...props} loadedAt={2} />)
    await settle()

    expect(status()).toBe("Guardado")
    expect(card("f-descripcion").querySelector<HTMLInputElement>("[data-card-name]")!.disabled).toBe(false)
    expect(templateEditorState.open.value).toBe(true)
    expect(closed).toEqual([])
    stopWatching()
    view.unmount()
    expect(templateEditorState.open.value).toBe(false)
  })
})

describe("TemplateFormBuilder: barra y tarjetas sin adornos", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
    vi.mocked(templateApi.checkTemplateDraft).mockResolvedValue({ problems: [] })
    vi.mocked(templateApi.getTemplateAiPermissions).mockResolvedValue({ fields: [] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("la barra no tiene «Más», «Ajustes», «Deshacer» ni «Rehacer»: a la izquierda solo «Volver», y el estado del guardado solo para lectores de pantalla", async () => {
    await mountForm({ template: officialTemplate() })
    const actions = topBar().querySelector<HTMLElement>('[role="group"][aria-label="Acciones de la plantilla"]')!

    expect(buttonIn(topBar(), "Más")).toBeUndefined()
    for (const gone of ["Ajustes", "Datos", "Diseño"]) expect(buttonIn(topBar(), gone), gone).toBeUndefined()
    expect(topBar().querySelector('[aria-label="Más"], [data-tour="template-more"]')).toBeNull()
    const left = [...topBar().querySelectorAll<HTMLButtonElement>("button")].filter((button) => !actions.contains(button))
    expect(left.map((button) => button.getAttribute("aria-label") ?? button.textContent?.trim())).toEqual(["Volver"])
    for (const label of ["Deshacer", "Rehacer"]) expect(cardButton(topBar(), label), label).toBeNull()
    const saveStatus = body().querySelector<HTMLElement>("[data-save-status]")!
    expect(saveStatus.className.split(" ")).toContain("sr-only")
    expect(saveStatus.getAttribute("aria-live")).toBe("polite")
  })

  it("Ctrl+Z deshace las tarjetas en «Formulario» y no las toca desde «Documento»", async () => {
    vi.mocked(templateApi.getTemplateForm).mockResolvedValue({ formulario: { secciones: [] }, variables_sistema: [], tiene_documento: false })
    vi.mocked(templateApi.getTemplateAiPermissions).mockResolvedValue({ fields: [] })
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, blob: async () => new Blob(["a4"]) })))
    const { payload, unmount } = await mountForm({ template: officialTemplate() })
    const before = JSON.stringify(payload())
    await typeIn(card("f-descripcion").querySelector("[data-card-name]"), "Resumen")
    const typed = JSON.stringify(payload())

    await openDocument()
    await undoShortcut()
    expect(JSON.stringify(payload())).toBe(typed)

    await backFromDocument()
    await undoShortcut()
    expect(JSON.stringify(payload())).toBe(before)
    unmount()
    vi.unstubAllGlobals()
  })

  it("ninguna tarjeta muestra líneas de ayuda, ni al elegirla", async () => {
    await mountForm({ template: officialTemplate() })
    const HELP = ["Texto de respuesta larga", "Texto de respuesta corta", "Se imprime igual", "Pulse la tarjeta", "Pulse una celda", "El docente recibe este texto", "Haga clic en una respuesta", "El docente agrega las entradas"]
    const cards = [...body().querySelectorAll<HTMLElement>("[data-field-card]")]
    expect(cards.length).toBeGreaterThan(10)
    for (const shown of cards) {
      await pick(shown)
      const id = shown.getAttribute("data-field-card")!
      expect(card(id).querySelector("[data-card-description], [data-card-short], [data-card-long]"), id).toBeNull()
      for (const text of HELP) expect(card(id).textContent, `${id}: ${text}`).not.toContain(text)
    }
  })
})
