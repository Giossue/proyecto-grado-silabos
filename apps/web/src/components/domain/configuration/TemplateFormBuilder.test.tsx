import { act, fireEvent, render } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as templateApi from "@/api/template"
import type { TemplateDraftPayload, TemplatePayload } from "@/api/template"
import { body, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { TemplateFormBuilder } from "@/components/domain/configuration/TemplateFormBuilder"
import { NO_TABLES, draftPayload } from "@/components/domain/configuration/templateDraftState"
import { addInSection, buttonIn, card, cardButton, changedFields, closeSettings, mountForm, officialTemplate, openMenu, openSettings, pick, sectionCard, typeIn } from "@/components/domain/configuration/templateFormTesting"
import { setTemplateRuntime, templateRuntime } from "@/lib/blocks/runtime"
import { templateEditorState } from "@/state/templateEditor"
import { layoutOf, styleDraftOf } from "@/lib/documentLayout"
import { createWrapper } from "@/test/render"
import { toast } from "@/lib/toast"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template")
const wordEditor = vi.hoisted(() => ({ props: null as null | { fields: Array<{ id: string; label: string }>; source: Blob | null; onChange: () => void } }))
vi.mock("@/components/domain/configuration/TemplateWordEditor", async () => {
  return {
    default: function WordEditorDouble(props: { fields: Array<{ id: string; label: string }>; source: Blob | null; onChange: () => void; handleRef?: { current: { exportDocument: () => Promise<Blob | null> } | null } }) {
      wordEditor.props = props
      if (props.handleRef) props.handleRef.current = { exportDocument: async () => new Blob(["docx"]) }
      return <div data-word-double>{props.fields.map((field) => field.label).join("|")}</div>
    },
  }
})
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() } }))

type Template = NonNullable<TemplatePayload["template"]>

const untouched = (template: Template): TemplateDraftPayload =>
  draftPayload({ sections: template.sections, title: template.titleBlock.text, layout: layoutOf(template.layout), style: styleDraftOf(templateRuntime().definition?.document), tables: NO_TABLES, variables: null, presets: null }, template.titleBlock.text)
const fieldOf = (payload: TemplateDraftPayload, key: string) => payload.sections.flatMap((section) => section.fields).find((field) => field.key === key)
const keysOf = (payload: TemplateDraftPayload, section: string): string[] => payload.sections.find((item) => item.key === section)!.fields.map((field) => field.key)
const typeOf = (id: string): string => card(id).querySelector("[data-card-type]")!.textContent!.trim()
const topBar = (): HTMLElement => body().querySelector<HTMLElement>("[data-form-topbar]")!
const status = (): string => body().querySelector("[data-save-status]")!.textContent!.trim()
const menuItem = (text: string): HTMLElement | undefined =>
  [...body().querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"]')].find((item) => item.textContent?.trim() === text)
const chooseInMenu = async (text: string): Promise<void> => {
  const item = menuItem(text)
  expect(item, text).toBeTruthy()
  fireEvent.click(item!)
  await settle()
}

const OFFICIAL_KINDS: Record<string, string> = {
  asignatura: "Diseño fijo",
  nombre_campus: "Desplegable",
  correquisitos_asignatura: "Texto con respuestas",
  formacion_docente: "Párrafo",
  descripcion: "Párrafo",
  objetivo_general: "Párrafo",
  objetivos_especificos: "Tabla (el docente agrega filas)",
  resultados_aprendizaje: "Tabla (el docente agrega filas)",
  habilidades_blandas: "Párrafo",
  unidades: "Diseño fijo",
  metodologia: "Párrafo",
  tecnicas_ensenanza: "Párrafo",
  recursos_medios: "Párrafo",
  herramientas_tic: "Párrafo",
  ambientes_aprendizaje: "Párrafo",
  indicadores_evaluacion: "Diseño fijo",
  componentes_evaluacion: "Diseño fijo",
  contribucion_perfil: "Tabla (el docente agrega filas)",
  conducta_etica: "Texto con respuestas",
  bibliografia: "Tabla (el docente agrega filas)",
  bibliografia_complementaria: "Tabla (el docente agrega filas)",
  verificacion_bibliografia: "Texto fijo",
  firmas: "Diseño fijo",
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
    expect(cards.map((item) => item.getAttribute("data-field-card"))).toEqual(template.sections.flatMap((section) => section.fields.map((field) => field.id)))
    expect(cards.map((item) => item.querySelector<HTMLInputElement>("[data-card-name]")!.value)).toEqual(template.sections.flatMap((section) => section.fields.map((field) => field.label)))
    expect(body().querySelector("[data-sheet]")).toBeNull()
  })

  it("deduce el tipo de cada tarjeta oficial con las reglas del servidor", async () => {
    const template = officialTemplate()
    await mountForm({ template })

    const found = Object.fromEntries(template.sections.flatMap((section) => section.fields.map((field) => [field.key, typeOf(field.id)])))
    expect(found).toEqual(OFFICIAL_KINDS)
    expect(card("f-nombre_campus").querySelector("[data-card-options]")).not.toBeNull()
    expect(card("f-firmas").querySelector("[data-card-required]")).toBeNull()
    expect((await openSettings("f-descripcion")).querySelector("[data-card-format]")).not.toBeNull()
    await closeSettings()
  })

  it("nombre, ayuda, «Obligatoria», duplicar, borrar y deshacer cambian solo esa tarjeta", async () => {
    const template = officialTemplate()
    const { payload } = await mountForm({ template })
    const base = payload()

    await typeIn(card("f-descripcion").querySelector("[data-card-name]"), "Descripción de la asignatura")
    expect(changedFields(base, payload())).toEqual(["descripcion"])
    expect(fieldOf(payload(), "descripcion")!.label).toBe("Descripción de la asignatura")

    await openMenu(card("f-descripcion").querySelector("[data-card-more]"))
    await chooseInMenu("Ayuda")
    await typeIn(card("f-descripcion").querySelector("[data-card-help]"), "Resuma la asignatura")
    expect(changedFields(base, payload())).toEqual(["descripcion"])
    expect(fieldOf(payload(), "descripcion")!.help).toBe("Resuma la asignatura")

    await pick(card("f-objetivo_general").querySelector<HTMLElement>("[data-card-required]")!)
    expect(changedFields(base, payload())).toEqual(["descripcion", "objetivo_general"])
    const optional = fieldOf(payload(), "objetivo_general")!.content.content![0]!.content![0]!
    expect(optional.type).toBe("response")
    expect(optional.attrs).toMatchObject({ kind: "texto", required: false, format: true })
    await pick(card("f-objetivo_general").querySelector<HTMLElement>("[data-card-required]")!)
    expect(changedFields(base, payload())).toEqual(["descripcion"])

    await pick(cardButton(card("f-metodologia"), "Duplicar")!)
    const after = payload()
    expect(keysOf(after, "metodologia").length).toBe(keysOf(base, "metodologia").length + 1)
    expect(keysOf(after, "metodologia")[1]).not.toBe("metodologia")
    expect(changedFields(base, after).sort()).toEqual(["descripcion", keysOf(after, "metodologia")[1]].sort())

    await pick(cardButton(card("f-recursos_medios"), "Eliminar")!)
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

    await openMenu(card("f-tecnicas_ensenanza").querySelector("[data-card-more]"))
    await chooseInMenu("Subir")
    expect(keysOf(payload(), "metodologia").slice(0, 2)).toEqual(["tecnicas_ensenanza", "metodologia"])

    await openMenu(card("f-tecnicas_ensenanza").querySelector("[data-card-more]"))
    fireEvent.keyDown(menuItem("Mover a otra sección")!, { key: "ArrowRight" })
    await settle()
    await chooseInMenu("2. Descripción de la asignatura")
    expect(keysOf(payload(), "descripcion")).toEqual(["descripcion", "tecnicas_ensenanza"])
    expect(fieldOf(payload(), "tecnicas_ensenanza")).toEqual(fieldOf(base, "tecnicas_ensenanza"))
  })

  it("«Agregar» de una sección deja la pregunta y el texto fijo al final de esa sección y la sección nueva justo después", async () => {
    const template = officialTemplate()
    const { payload } = await mountForm({ template })

    await pick(card("f-objetivo_general"))
    expect(card("f-objetivo_general").getAttribute("data-selected")).toBe("true")

    await addInSection("s-objetivos", "Agregar pregunta")
    const question = keysOf(payload(), "objetivos")[2]!
    expect(keysOf(payload(), "objetivos")).toEqual(["objetivo_general", "objetivos_especificos", question])
    expect(fieldOf(payload(), question)!.quien_llena).toBe("carrera")
    const created = body().querySelectorAll<HTMLElement>("[data-field-card]")[7]!
    expect(created.getAttribute("data-selected")).toBe("true")
    expect(created.querySelector("[data-card-type]")!.textContent!.trim()).toBe("Párrafo")

    await addInSection("s-objetivos", "Agregar texto fijo")
    const fixed = keysOf(payload(), "objetivos")[3]!
    expect(fieldOf(payload(), fixed)!.quien_llena).toBe("institucional")
    expect(body().querySelectorAll<HTMLElement>("[data-field-card]")[8]!.querySelector("[data-card-type]")!.textContent!.trim()).toBe("Texto fijo")

    await addInSection("s-objetivos", "Agregar sección")
    expect(payload().sections.map((section) => section.key).indexOf("objetivos") + 1).toBe(payload().sections.findIndex((section) => section.title === "Nueva sección"))

    await pick(sectionCard("s-descripcion").querySelector<HTMLElement>("[data-section-toggle]")!)
    await addInSection("s-descripcion", "Agregar pregunta")
    expect(keysOf(payload(), "descripcion")[0]).toBe("descripcion")
    expect(keysOf(payload(), "descripcion")).toHaveLength(2)
  })

  it("«Agregar texto fijo» se deshace de una vez", async () => {
    const template = officialTemplate()
    const { payload } = await mountForm({ template })
    const before = JSON.stringify(payload())

    await pick(card("f-objetivo_general"))
    await addInSection("s-objetivos", "Agregar texto fijo")
    const fixed = keysOf(payload(), "objetivos")[2]!
    expect(fieldOf(payload(), fixed)!.quien_llena).toBe("institucional")

    await pick(cardButton(topBar(), "Deshacer")!)
    expect(JSON.stringify(payload())).toBe(before)
    expect(cardButton(topBar(), "Deshacer")!.disabled).toBe(true)
  })

  it("«Guardar» muestra su estado y pasa por los sílabos afectados", async () => {
    let finish: (value: { message: string }) => void = () => {}
    vi.mocked(templateApi.importTemplateJson).mockReturnValue(new Promise((resolve) => { finish = resolve }))
    vi.mocked(templateApi.getTemplateDraftImpact).mockResolvedValue({ affected: true, in_progress: 1, keep: 2, lose: 0, back_to_draft: 0, careers: [] })
    const template = officialTemplate()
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

  it("«Vista previa» muestra la hoja Word del borrador y «Volver a editar» vuelve a las tarjetas", async () => {
    const template = officialTemplate()
    vi.mocked(templateApi.previewTemplateDraft).mockResolvedValue({ sheets: template.sections, sections: [] } as unknown as Awaited<ReturnType<typeof templateApi.previewTemplateDraft>>)
    const { payload } = await mountForm({ template })

    await pick(buttonIn(topBar(), "Vista previa")!)

    expect(vi.mocked(templateApi.previewTemplateDraft).mock.calls[0]![1]).toEqual(payload())
    expect(body().querySelectorAll("[data-sheet]").length).toBeGreaterThan(0)
    expect(body().querySelector("[data-sheet] .template-sheet-title")!.textContent).toBe(template.titleBlock.text)
    expect([...body().querySelectorAll("[data-sheet] h3")].map((title) => title.textContent)).toEqual(template.sections.map((section) => section.title))
    expect(body().querySelector("[data-field-card]")).toBeNull()

    await pick(buttonIn(topBar(), "Volver a editar")!)
    expect(body().querySelector("[data-sheet]")).toBeNull()
    expect(body().querySelectorAll("[data-field-card]").length).toBeGreaterThan(0)
  })

  it("sin tocar nada envía la plantilla oficial byte a byte; editar una tarjeta cambia solo ese campo", async () => {
    const template = officialTemplate()
    const { payload } = await mountForm({ template })

    await pick(card("f-nombre_campus"))
    await pick(sectionCard("s-bibliografia"))
    await openMenu(card("f-firmas").querySelector("[data-card-more]"))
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

  it("la pestaña «Documento» abre el editor de Word en blanco con su cinta en la barra, con las preguntas y los datos del sistema para insertar; un cambio marca cambios y «Guardar» sube el .docx", async () => {
    vi.mocked(templateApi.getTemplateForm).mockResolvedValue({ formulario: { secciones: [] }, variables_sistema: [], tiene_documento: false })
    vi.mocked(templateApi.getTemplateAiPermissions).mockResolvedValue({ fields: [] })
    vi.mocked(templateApi.saveTemplateForm).mockResolvedValue({ message: "ok", formulario: { secciones: [] } })
    vi.mocked(templateApi.saveTemplateDocument).mockResolvedValue({ message: "Documento guardado.", campos: [] })
    const blank = new Blob(["a4"])
    const fetched = vi.fn(async () => ({ ok: true, blob: async () => blank }))
    vi.stubGlobal("fetch", fetched)
    const view = render(<TemplateFormBuilder template={namedTemplate()} onChanged={vi.fn()} variables={[{ key: "nombre_docente", label: "Nombre del docente", sample: "" }]} />, { wrapper: createWrapper() })
    await settle()

    await pick(body().querySelector<HTMLElement>('[data-builder-view="documento"]')!)
    await settle()

    expect(body().querySelector("[data-template-document]")).toBeTruthy()
    const ribbon = topBar().querySelector<HTMLElement>("#plantilla-cinta-word")!
    expect(ribbon.classList.contains("hidden")).toBe(false)
    expect(topBar().querySelector('[role="tablist"]')).toBeNull()
    await pick(body().querySelector<HTMLElement>('[data-builder-view="formulario"]')!)
    expect(ribbon.isConnected && ribbon.classList.contains("hidden")).toBe(true)
    await pick(body().querySelector<HTMLElement>('[data-builder-view="documento"]')!)
    expect(wordEditor.props!.fields).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "formulario:descripcion", label: "Descripción", metadata: { clave: "formulario:descripcion" } }),
      expect.objectContaining({ id: "sistema:nombre_docente", label: "Nombre del docente" }),
    ]))
    expect(wordEditor.props).not.toHaveProperty("initialHtml")
    expect(fetched).toHaveBeenCalledWith("/plantilla/documento-a4.docx")
    expect(wordEditor.props!.source).toBe(blank)
    expect(body().querySelector("[data-word-field-list]")).toBeNull()
    expect(status()).toBe("Guardado")

    act(() => wordEditor.props!.onChange())
    expect(status()).toBe("Cambios sin guardar")
    await pick(buttonIn(topBar(), "Guardar")!)

    expect(templateApi.saveTemplateDocument).toHaveBeenCalledWith("oficial", expect.any(Blob))
    view.unmount()
    vi.unstubAllGlobals()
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
    vi.mocked(templateApi.getTemplateBlockCode).mockReturnValue(new Promise(() => {}))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("la barra no tiene «Más»: a la izquierda «Volver», «Deshacer» y «Rehacer» como iconos, y el estado del guardado solo para lectores de pantalla", async () => {
    await mountForm({ template: officialTemplate() })
    const actions = topBar().querySelector<HTMLElement>('[role="group"][aria-label="Acciones de la plantilla"]')!

    expect(buttonIn(topBar(), "Más")).toBeUndefined()
    expect(topBar().querySelector('[aria-label="Más"], [data-tour="template-more"]')).toBeNull()
    const left = [...topBar().querySelectorAll<HTMLButtonElement>("button")].filter((button) => !actions.contains(button))
    expect(left.map((button) => button.getAttribute("aria-label") ?? button.textContent?.trim())).toEqual(["Volver", "Deshacer", "Rehacer"])
    for (const label of ["Deshacer", "Rehacer"]) {
      const button = cardButton(topBar(), label)!
      expect(button.textContent!.trim(), label).toBe("")
      expect(button.querySelector("svg"), label).toBeTruthy()
    }
    const saveStatus = topBar().querySelector<HTMLElement>("[data-save-status]")!
    expect(saveStatus.className.split(" ")).toContain("sr-only")
    expect(saveStatus.getAttribute("aria-live")).toBe("polite")
  })

  it("«Ajustes» abre una sola ventana «Ajustes de la plantilla» con las pestañas «Datos» y «Diseño», y «Listo» la cierra", async () => {
    const { payload } = await mountForm({ template: officialTemplate() })
    const base = JSON.stringify(payload())
    const open = topBar().querySelector<HTMLButtonElement>('[data-form-settings-button][data-tour="template-settings"]')!
    expect(open.textContent!.trim()).toBe("Ajustes")
    for (const gone of ["Datos", "Diseño"]) expect(buttonIn(topBar(), gone), gone).toBeUndefined()

    fireEvent.click(open)
    await settle()
    expect(body().querySelectorAll('[role="dialog"]')).toHaveLength(1)
    const dialog = body().querySelector<HTMLElement>('[role="dialog"][data-form-settings]')!
    expect(dialog.querySelector("h2")!.textContent).toBe("Ajustes de la plantilla")
    const tabs = [...dialog.querySelectorAll<HTMLElement>('[role="tab"]')]
    expect(tabs.map((tab) => tab.textContent?.trim())).toEqual(["Datos", "Diseño"])
    expect(tabs[0]!.getAttribute("aria-selected")).toBe("true")
    expect(dialog.querySelector("[data-form-data]")).toBeTruthy()
    expect(dialog.querySelector("[data-form-design-panel]")).toBeNull()

    fireEvent.mouseDown(tabs[1]!, { button: 0 })
    await settle()
    expect(dialog.querySelector("[data-form-design-panel]")).toBeTruthy()
    expect(dialog.querySelector("[data-form-data]")).toBeNull()

    fireEvent.click(buttonIn(dialog, "Listo")!)
    await settle()
    expect(body().querySelector('[role="dialog"]')).toBeNull()
    expect(JSON.stringify(payload())).toBe(base)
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
