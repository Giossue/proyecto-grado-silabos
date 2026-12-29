import type { ReactNode } from "react"
import { act, fireEvent, render } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as templateApi from "@/api/template"
import type { TemplateDraftPayload, TemplatePayload } from "@/api/template"
import { body, settle, undoShortcut } from "@/components/domain/configuration/templateBuilderTesting"
import { TemplateFormBuilder } from "@/components/domain/configuration/TemplateFormBuilder"
import { draftPayload } from "@/components/domain/configuration/templateDraftState"
import { formFromSections } from "@/components/domain/configuration/templateFormJson"
import { buttonIn, card, cardButton, changedFields, chooseInCardMenu, confirmRemove, mountForm, officialTemplate, openCardMenu, openMenu, pick, removeDialog, sectionCard, typeIn, withStaleCondition } from "@/components/domain/configuration/templateFormTesting"
import { setTemplateRuntime, templateRuntime } from "@/lib/blocks/runtime"
import { templateEditorState } from "@/state/templateEditor"
import { layoutOf, styleDraftOf } from "@/lib/documentLayout"
import { createWrapper } from "@/test/render"
import { toast } from "@/lib/toast"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template")
const wordEditor = vi.hoisted(() => ({ props: null as null | { templateId: string; fields: Array<{ clave: string; nombre: string }>; form: unknown; disabled?: boolean; onChange: () => void; onSave?: () => void; onBack?: (place: HTMLElement | "broken" | null) => void } }))
vi.mock("@/components/domain/configuration/TemplateWordEditor", () => ({
  default: function WordEditorDouble(props: NonNullable<typeof wordEditor.props> & { handleRef?: { current: { exportDocument: () => Promise<Blob | null>; documentKey: () => string | null } | null } }) {
    wordEditor.props = props
    if (props.handleRef) props.handleRef.current = { exportDocument: async () => new Blob(["docx"]), documentKey: () => "hoja-1" }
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
    vi.mocked(templateApi.saveTemplateForm).mockResolvedValue({ message: "ok", formulario: { secciones: [] } })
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
    expect(labels(card("f-nombre_campus"))).toEqual(["Nombre*(obligatorio)", "Tipo de respuesta", "Opciones", "Obligatoria"])
    await chooseInCardMenu("f-descripcion", "Descripción")
    expect(labels(card("f-descripcion"))).toEqual(["Nombre*(obligatorio)", "Tipo de respuesta", "Descripción", "Obligatoria"])
    expect(card("f-nombre_campus").querySelector<HTMLInputElement>("[data-card-name]")!.labels![0]!.textContent).toContain("Nombre")
  })

  it("nombre, ayuda, «Obligatoria», duplicar, borrar y deshacer cambian solo esa tarjeta", async () => {
    const template = officialTemplate()
    const { payload } = await mountForm({ template })
    const base = payload()

    await typeIn(card("f-descripcion").querySelector("[data-card-name]"), "Descripción de la asignatura")
    expect(changedFields(base, payload())).toEqual(["descripcion"])
    expect(fieldOf(payload(), "descripcion")!.label).toBe("Descripción de la asignatura")

    await chooseInCardMenu("f-descripcion", "Descripción")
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

  it("«Guardar» muestra su estado y guarda directo, sin el aviso de «Sílabos afectados»", async () => {
    let finish: () => void = () => {}
    vi.mocked(templateApi.saveTemplateForm).mockReturnValue(new Promise((resolve) => { finish = () => resolve({ message: "ok", formulario: { secciones: [] } }) }))
    const template = namedTemplate()
    const { payload, onChanged } = await mountForm({ template })
    expect(status()).toBe("Guardado")

    await typeIn(card("f-descripcion").querySelector("[data-card-name]"), "Resumen")
    expect(status()).toBe("Cambios sin guardar")

    await pick(buttonIn(topBar(), "Guardar")!)
    expect(body().querySelector('[role="dialog"]')).toBeNull()
    expect(body().textContent).not.toContain("Sílabos afectados")
    expect(status()).toBe("Guardando…")
    expect(vi.mocked(templateApi.saveTemplateForm).mock.calls[0]![1]).toEqual(formFromSections(payload().sections))

    await act(async () => finish())
    await settle()
    expect(status()).toBe("Guardado")
    expect(onChanged).toHaveBeenCalled()
  })

  it("cada tarjeta cuenta sus problemas antes de guardar", async () => {
    const template = withStaleCondition(officialTemplate(), "descripcion")
    await mountForm({ template })

    expect(card("f-descripcion").querySelector("[data-card-problems]")!.textContent).toContain("1 problema")
    expect(card("f-descripcion").textContent).toContain("La pregunta de la condición ya no está antes de esta")
    expect(card("f-objetivo_general").querySelector("[data-card-problems]")).toBeNull()
  })

  it("«Ver como docente» y «Guardar» van solo en el formulario: la hoja se guarda desde su propio editor, y ahí «Guardar» sale con el aviso si el guardado falla", async () => {
    vi.mocked(templateApi.getTemplateForm).mockResolvedValue({ formulario: { secciones: [] }, variables_sistema: [], tiene_documento: false })
    const builder = (view: "formulario" | "documento") => <TemplateFormBuilder template={namedTemplate()} onChanged={vi.fn()} view={view} teacherAction={<button type="button">Ver como docente</button>} />
    const names = (): string[] => [...topBar().querySelectorAll<HTMLElement>('[role="group"] button')].map((button) => button.textContent!.trim())
    const form = render(builder("formulario"), { wrapper: createWrapper() })
    await settle()
    expect(names()).toEqual(["Ver como docente", "Guardar"])
    expect(body().querySelector("[data-document-view]")).toBeNull()
    form.unmount()

    const view = render(builder("documento"), { wrapper: createWrapper() })
    await settle()
    expect(topBar()).toBeNull()
    expect(body().querySelector<HTMLElement>("[data-document-view]")!.hasAttribute("inert")).toBe(false)

    vi.mocked(templateApi.saveTemplateDocument).mockRejectedValueOnce(new Error("sin red")).mockResolvedValue({ message: "ok", campos: [], avisos: [], formulario_cambiado: false })
    act(() => wordEditor.props!.onChange())
    act(() => wordEditor.props!.onSave!())
    await settle()
    expect(topBar()).toBeNull()
    expect(body().querySelector<HTMLElement>("[data-document-view]")!.classList.contains("inset-0")).toBe(true)
    const failure = body().querySelector<HTMLElement>("[data-document-error]")!
    expect(failure.querySelector('[role="alert"]')!.textContent).toContain("No se pudo guardar la plantilla")

    await pick(buttonIn(failure, "Guardar")!)
    expect(templateApi.saveTemplateDocument).toHaveBeenCalledTimes(2)
    expect(body().querySelector("[data-document-error]")).toBeNull()
    view.unmount()
  })

  it("el documento abre a pantalla completa, sin la barra ni las tarjetas; su «Volver» sale, y con cambios avisa antes", async () => {
    vi.mocked(templateApi.getTemplateForm).mockResolvedValue({ formulario: { secciones: [] }, variables_sistema: [], tiene_documento: false })
    const onLeave = vi.fn()
    const view = render(<TemplateFormBuilder template={namedTemplate()} onChanged={vi.fn()} onLeave={onLeave} view="documento" />, { wrapper: createWrapper() })
    await settle()
    const documentView = body().querySelector<HTMLElement>("[data-document-view]")!
    expect(topBar()).toBeNull()
    expect(body().querySelector("[data-field-card]")).toBeNull()
    expect(documentView.classList.contains("fixed")).toBe(true)
    expect(documentView.classList.contains("inset-0")).toBe(true)
    expect(templateEditorState.documentOpen.value).toBe(true)

    act(() => wordEditor.props!.onChange())
    await backFromDocument()
    expect(onLeave).not.toHaveBeenCalled()
    expect(body().querySelector('[role="alertdialog"], [role="dialog"]')!.textContent).toContain("Hay cambios sin guardar")
    await pick(buttonIn(body(), "Volver y descartar cambios")!)
    expect(onLeave).toHaveBeenCalledTimes(1)
    view.unmount()
    expect(templateEditorState.documentOpen.value).toBe(false)
  })

  it("si la hoja no abre, queda la barra con «Volver»", async () => {
    vi.mocked(templateApi.getTemplateForm).mockResolvedValue({ formulario: { secciones: [] }, variables_sistema: [], tiene_documento: false })
    const onLeave = vi.fn()
    const view = render(<TemplateFormBuilder template={namedTemplate()} onChanged={vi.fn()} onLeave={onLeave} view="documento" />, { wrapper: createWrapper() })
    await settle()
    act(() => wordEditor.props!.onBack!("broken"))

    expect(topBar().querySelector("h1")!.textContent).toBe("Documento")
    await pick(buttonIn(topBar(), "Volver")!)
    expect(onLeave).toHaveBeenCalledTimes(1)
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
      expect(templateApi.saveTemplateForm).toHaveBeenCalled()
      expect(onLeave).not.toHaveBeenCalled()

      view.rerender(<TemplateFormBuilder {...props} template={{ ...template, titleBlock: { text: "GUARDADA" } }} />)
      await settle()

      expect(onLeave).not.toHaveBeenCalled()
      expect(status()).toBe("Guardado")
      expect(card("f-descripcion").querySelector<HTMLInputElement>("[data-card-name]")!.disabled).toBe(false)
      view.unmount()
      vi.mocked(templateApi.saveTemplateForm).mockClear()
    }
  })

  it("el documento abre el editor de Word con las preguntas y los datos del sistema para insertar; un cambio marca cambios, y «Guardar» (también el de la hoja) sube el .docx", async () => {
    vi.mocked(templateApi.getTemplateForm).mockResolvedValue({ formulario: { secciones: [] }, variables_sistema: [], tiene_documento: false })
    vi.mocked(templateApi.saveTemplateForm).mockResolvedValue({ message: "ok", formulario: { secciones: [] } })
    vi.mocked(templateApi.saveTemplateDocument).mockResolvedValue({ message: "Documento guardado.", campos: [], avisos: [], formulario_cambiado: false })
    const view = render(<TemplateFormBuilder template={namedTemplate()} onChanged={vi.fn()} view="documento" variables={[{ key: "nombre_docente", label: "Nombre del docente", sample: "" }]} />, { wrapper: createWrapper() })
    await settle()

    expect(body().querySelector("[data-template-document]")).toBeTruthy()
    expect(wordEditor.props!.templateId).toBe("oficial")
    expect(wordEditor.props!.form).toEqual(formFromSections(namedTemplate().sections))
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

    expect(templateApi.saveTemplateDocument).toHaveBeenCalledWith("oficial", expect.any(Blob), "hoja-1", formFromSections(namedTemplate().sections), false, {})
    expect(templateApi.saveTemplateForm).not.toHaveBeenCalled()
    view.unmount()
  })

  it("después de guardar vuelve a editar aunque la recarga traiga la misma plantilla", async () => {
    const props = { template: namedTemplate(), onChanged: vi.fn(), loadedAt: 1 }
    const view = render(<TemplateFormBuilder {...props} />, { wrapper: createWrapper() })
    await settle()
    await typeIn(card("f-descripcion").querySelector("[data-card-name]"), "Resumen")

    await pick(buttonIn(topBar(), "Guardar")!)

    expect(templateApi.saveTemplateForm).toHaveBeenCalled()
    expect(props.onChanged).toHaveBeenCalledTimes(1)

    view.rerender(<TemplateFormBuilder {...props} loadedAt={2} />)
    await settle()

    expect(status()).toBe("Guardado")
    expect(card("f-descripcion").querySelector<HTMLInputElement>("[data-card-name]")!.disabled).toBe(false)
    view.unmount()
  })
})

describe("TemplateFormBuilder: eliminar lo que está en el Word", () => {
  const inDocument = (questions: string[] | null) => {
    const parts = { formulario: { secciones: [] }, variables_sistema: [], tiene_documento: true, preguntas_en_documento: questions }
    vi.mocked(templateApi.getTemplateForm).mockResolvedValue(parts)
  }
  const chooseRemoveSection = async (id: string): Promise<void> => {
    await openMenu(cardButton(sectionCard(id), "Más opciones de la sección"))
    await chooseInMenu("Eliminar la sección")
  }
  beforeEach(() => {
    vi.resetAllMocks()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
  })

  it("avisa que la celda saldrá vacía y que hay que quitar el campo del Word, y al confirmar la elimina", async () => {
    inDocument(["recursos_medios"])
    const { payload } = await mountForm({ template: officialTemplate() })

    await chooseInCardMenu("f-recursos_medios", "Eliminar")
    expect(removeDialog()!.textContent).toContain("Está en el documento de Word: su celda saldrá vacía en el PDF y deberá quitar ese campo del Word para volver a guardarlo")
    await confirmRemove()
    expect(fieldOf(payload(), "recursos_medios")).toBeUndefined()
  })

  it("al eliminar una sección cuenta las preguntas suyas que están en el Word", async () => {
    inDocument(["recursos_medios", "metodologia", "descripcion"])
    await mountForm({ template: officialTemplate() })

    await chooseRemoveSection("s-metodologia")
    expect(removeDialog()!.textContent).toContain("2 de ellas están en el documento de Word: sus celdas saldrán vacías en el PDF y deberá quitar esos campos del Word para volver a guardarlo")
    await pick(buttonIn(removeDialog()!, "Cancelar")!)
  })

  it.each([["no la usa", ["descripcion"]], ["no se pudo leer", null]])("si el Word %s, confirma como siempre", async (_case, questions) => {
    inDocument(questions)
    const { payload } = await mountForm({ template: officialTemplate() })

    await chooseInCardMenu("f-recursos_medios", "Eliminar")
    expect(removeDialog()!.textContent).not.toContain("Word")
    await confirmRemove()
    expect(fieldOf(payload(), "recursos_medios")).toBeUndefined()
  })
})

describe("TemplateFormBuilder: barra y tarjetas sin adornos", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.useFakeTimers()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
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

  it("Ctrl+Z deshace las tarjetas", async () => {
    const { payload, unmount } = await mountForm({ template: officialTemplate() })
    const before = JSON.stringify(payload())
    await typeIn(card("f-descripcion").querySelector("[data-card-name]"), "Resumen")
    expect(JSON.stringify(payload())).not.toBe(before)

    await undoShortcut()
    expect(JSON.stringify(payload())).toBe(before)
    unmount()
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
