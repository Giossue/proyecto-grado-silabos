import { act, fireEvent } from "@testing-library/react"
import { useEffect, useRef } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getSession } from "@/api/session"
import { createTemplate, getTemplate, getTemplateExampleCases, getTemplateForm, saveTemplateForm, previewTemplateForm, type TemplatePayload } from "@/api/template"
import { TemplateFormBuilder } from "@/components/domain/configuration/TemplateFormBuilder"
import { reloadPage } from "@/lib/reloadPage"
import { screenTours } from "@/lib/screenTours"
import { navigation } from "@/test/nextNavigation"
import { renderWithProviders } from "@/test/render"
import { formFromSections } from "@/components/domain/configuration/templateFormJson"
import { templateEditorState } from "@/state/templateEditor"
import AdminTemplatePage from "./AdminTemplatePage"
import "@/components/domain/syllabus/SyllabusTeacherForm"

vi.mock("next/navigation", () => import("@/test/nextNavigation"))
vi.mock("@/api/session", () => ({ getSession: vi.fn() }))
vi.mock("@/lib/reloadPage", () => ({ reloadPage: vi.fn() }))
vi.mock("@/api/template", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/template")>()),
  getTemplate: vi.fn(),
  createTemplate: vi.fn(),
  previewTemplateForm: vi.fn(),
  getTemplateForm: vi.fn(),
  getTemplateExampleCases: vi.fn(),
  saveTemplateForm: vi.fn(),
}))
vi.mock("@/components/domain/configuration/TemplateFormBuilder", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/domain/configuration/TemplateFormBuilder")>()
  return { ...actual, TemplateFormBuilder: vi.fn(actual.TemplateFormBuilder) }
})
vi.mock("@/components/domain/configuration/TemplateWordEditor", () => ({
  default: function WordEditorDouble({ onBack }: { onBack: (place: HTMLElement | null) => void }) {
    const place = useRef<HTMLUListElement>(null)
    useEffect(() => onBack(place.current), [])
    return <ul ref={place} data-word-double />
  },
}))
vi.mock("@/components/domain/configuration/TemplateDocumentPdf", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/domain/configuration/TemplateDocumentPdf")>()),
  TemplateDocumentPdf: ({ templateId, example, cases }: { templateId: string; example?: boolean; cases?: Record<string, string> }) => (
    <div data-pdf-double data-example={String(Boolean(example))} data-cases={JSON.stringify(cases ?? {})}>
      {templateId}
    </div>
  ),
}))

const payload: TemplatePayload = {
  processLock: null,
  logos: {
    institution: "/logo.png",
    faculty: "/faculty.png",
    institution_size: { width: 120, height: 40 },
    faculty_size: { width: 120, height: 40 },
  },
  template: {
    id: "template-1",
    name: "Plantilla institucional",
    description: null,
    titleBlock: { text: "PROGRAMA DE ASIGNATURA (SÍLABO)" },
    sections: [
      {
        id: "section-1",
        key: "descripcion",
        title: "Descripción de la asignatura",
        orientation: "portrait",
        fields: [
          { id: "field-1", key: "descripcion", label: "Descripción", quien_llena: "carrera", content: { type: "doc", content: [{ type: "paragraph" }] } },
          { id: "field-2", key: "sin_nombre", label: "", quien_llena: "carrera", content: { type: "doc", content: [{ type: "paragraph" }] } },
        ],
      },
    ],
  },
}
const locked: TemplatePayload = { ...payload, processLock: "Hay un proceso abierto", processLockDetail: { scope: "process", period: "2026-2027", delivery_on: null } }

const settle = async (rounds = 6): Promise<void> => {
  for (let round = 0; round < rounds; round += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

const body = (): HTMLElement => document.body
const buttons = (root: ParentNode = body()): HTMLButtonElement[] => [...root.querySelectorAll<HTMLButtonElement>("button")]
const buttonWithText = (text: string, root: ParentNode = body()): HTMLButtonElement | undefined => buttons(root).find((button) => button.textContent?.trim() === text)
const one = <T extends Element = HTMLElement>(selector: string): T => {
  const element = body().querySelector<T>(selector)
  if (!element) throw new Error(`No está ${selector}`)
  return element
}
const click = async (element: Element | null | undefined): Promise<void> => {
  expect(element).toBeTruthy()
  fireEvent.click(element as Element)
  await settle()
}
const topBar = (): HTMLElement => one("[data-form-topbar]")
const card = (id: string): HTMLElement => one(`[data-field-card="${id}"]`)
const rename = async (id: string, name: string): Promise<void> => {
  fireEvent.change(card(id).querySelector("[data-card-name]")!, { target: { value: name } })
  await settle()
}
const menuItems = (): string[] => [...body().querySelectorAll('[role="menuitem"]')].map((item) => item.textContent?.trim() ?? "")

const mountPage = async () => {
  const view = renderWithProviders(<AdminTemplatePage />)
  await settle()
  return view
}

const choice = (id: string): HTMLButtonElement => one<HTMLButtonElement>(`[data-template-choice="${id}"]`)
const startEditing = async (): Promise<void> => {
  await click(choice("formulario"))
}

const sheet = (): HTMLElement => one("[data-template-view] [data-pdf-double]")
const expectHome = (): void => {
  expect(body().querySelector("[data-form-builder], [data-template-view], section.teacher-form")).toBeNull()
  expect([...body().querySelectorAll("[data-template-choice]")].map((item) => item.getAttribute("data-template-choice"))).toEqual(["formulario", "documento", "docente", "formato"])
  expect(one('[data-tour="page-header"]').className).not.toContain("hidden")
  expect(navigation.fullPath).toBe("/admin/plantilla-silabo")
}

describe("AdminTemplatePage", () => {
  beforeEach(() => {
    navigation.reset("/admin/plantilla-silabo")
    vi.mocked(getSession).mockResolvedValue({
      user: { id: "admin-1", name: "Administración", email: "admin@ueb.edu.ec", email_verified: true, can_edit_identity: true },
      active_role: { id: "role-1", code: "administrador", career_id: null, career_name: null },
      available_roles: [],
    } as never)
    vi.mocked(getTemplate).mockReset()
    vi.mocked(getTemplate).mockResolvedValue(payload)
    vi.mocked(getTemplateForm).mockReset().mockResolvedValue({ formulario: { secciones: [] }, variables_sistema: [], tiene_documento: true })
    vi.mocked(getTemplateExampleCases).mockReset().mockResolvedValue({ casos: [] })
    vi.mocked(saveTemplateForm).mockReset().mockResolvedValue({ message: "ok", formulario: { secciones: [] } })
    vi.mocked(TemplateFormBuilder).mockClear()
  })

  it("empieza con cuatro opciones: editar el formulario o el documento, ver como docente o ver el formato", async () => {
    await mountPage()

    expectHome()
    for (const [id, title] of [["formulario", "Editar formulario"], ["documento", "Editar documento"], ["docente", "Ver como docente"], ["formato", "Ver formato"]]) expect(choice(id!).textContent).toContain(title)
    expect(body().querySelector('[data-tour="page-actions"]')).toBeNull()
  })

  it("«Ver formato» muestra el PDF del documento guardado, y nada del Formulario; al recargar sigue ahí y «Volver» regresa", async () => {
    const first = await mountPage()
    await click(choice("formato"))
    expect(navigation.fullPath).toBe("/admin/plantilla-silabo/formato")
    first.unmount()

    await mountPage()
    expect(sheet().textContent).toBe("template-1")
    expect(body().querySelector("h1")?.textContent).toBe("Formato de sílabo")
    for (const text of ["PROGRAMA DE ASIGNATURA (SÍLABO)", "Descripción de la asignatura", "Texto de la descripción", "Sin contenido"]) expect(body().textContent, text).not.toContain(text)
    await click(buttonWithText("Volver"))
    expectHome()
  })

  it("«Ver formato» empieza «Sin datos»: el documento guardado, sin casos y sin pedirlos", async () => {
    navigation.reset("/admin/plantilla-silabo/formato")
    await mountPage()

    const tabs = [...body().querySelectorAll<HTMLElement>('[role="tab"]')]
    expect(tabs.map((tab) => [tab.textContent, tab.getAttribute("aria-selected")])).toEqual([["Sin datos", "true"], ["Con ejemplo", "false"]])
    expect([sheet().getAttribute("data-example"), sheet().getAttribute("data-cases")]).toEqual(["false", "{}"])
    expect(body().querySelector("[data-template-example-cases]")).toBeNull()
    expect(getTemplateExampleCases).not.toHaveBeenCalled()
  })

  it("«Ver formato» con ejemplo muestra los casos, el PDF se pide con el que se elige, y «Sin datos» vuelve al documento guardado", async () => {
    vi.mocked(getTemplateExampleCases).mockResolvedValue({
      casos: [
        { clave: "practicas", nombre: "Prácticas", opciones: [{ valor: "Sí", etiqueta: "Si hay horas de prácticas (APE)" }, { valor: "No", etiqueta: "Si no hay horas de prácticas (APE)" }], por_omision: "Sí" },
      ],
    })
    navigation.reset("/admin/plantilla-silabo/formato")
    await mountPage()
    const tab = (label: string): HTMLElement => [...body().querySelectorAll<HTMLElement>('[role="tab"]')].find((item) => item.textContent === label)!

    fireEvent.mouseDown(tab("Con ejemplo"), { button: 0 })
    await settle()
    expect(getTemplateExampleCases).toHaveBeenCalledExactlyOnceWith("template-1")
    expect([sheet().getAttribute("data-example"), sheet().getAttribute("data-cases")]).toEqual(["true", "{}"])
    const rule = one("[data-template-example-case='practicas']")
    const option = (label: string): HTMLElement => [...rule.querySelectorAll<HTMLElement>('[role="radio"]')].find((item) => item.textContent?.trim() === label)!
    expect(option("Si hay horas de prácticas (APE)").getAttribute("aria-checked")).toBe("true")

    await click(option("Si no hay horas de prácticas (APE)"))
    expect([sheet().getAttribute("data-example"), sheet().getAttribute("data-cases")]).toEqual(["true", '{"practicas":"No"}'])
    expect(one("[data-template-example-case='practicas'] [aria-checked='true']").textContent?.trim()).toBe("Si no hay horas de prácticas (APE)")

    fireEvent.mouseDown(tab("Sin datos"), { button: 0 })
    await settle()
    expect(sheet().getAttribute("data-example")).toBe("false")
    expect(body().querySelector("[data-template-example-cases]")).toBeNull()
    expect(sheet().textContent).toBe("template-1")
  })

  it("«Editar formulario» abre las tarjetas directamente, sin el selector «Hoja | Tarjetas» ni la hoja editable", async () => {
    await mountPage()
    await startEditing()

    expect(body().querySelector("[data-form-builder]")).not.toBeNull()
    expect([...body().querySelectorAll("[data-field-card]")].map((item) => item.getAttribute("data-field-card"))).toEqual(["field-1", "field-2"])
    expect(body().querySelector("[data-view-switch]")).toBeNull()
    expect(body().querySelector("[data-template-ribbon]")).toBeNull()
    expect(body().querySelector("[data-template-view]")).toBeNull()
    expect(body().textContent).not.toMatch(/Vista:\s*Hoja/)
  })

  it("la edición queda en la dirección: al recargar sigue en las tarjetas, y «Volver» la quita", async () => {
    const first = await mountPage()
    await startEditing()
    expect(navigation.fullPath).toBe("/admin/plantilla-silabo/formulario")
    first.unmount()

    await mountPage()
    expect(body().querySelector("[data-form-builder]")).not.toBeNull()
    await click(buttonWithText("Volver", topBar()))
    expectHome()
  })

  it("«Editar documento» abre la hoja, queda en la dirección y su «Volver» regresa a las opciones", async () => {
    await mountPage()

    await click(choice("documento"))
    expect(navigation.fullPath).toBe("/admin/plantilla-silabo/documento")
    expect(body().querySelector("[data-field-card]")).toBeNull()
    await click(one("[data-word-double] a"))
    expectHome()
  })

  it("con «/documento» en la dirección abre directamente «Documento»", async () => {
    navigation.reset("/admin/plantilla-silabo/documento")
    await mountPage()

    expect(body().querySelector("[data-form-topbar]")).toBeNull()
    expect(one("[data-document-view]").hasAttribute("inert")).toBe(false)
    expect(body().querySelector("[data-field-card]")).toBeNull()
  })

  it("con un proceso de sílabos abierto, «/formulario» no abre las tarjetas y se quita de la dirección", async () => {
    navigation.reset("/admin/plantilla-silabo/formulario")
    vi.mocked(getTemplate).mockResolvedValue(locked)
    await mountPage()

    expect(body().querySelector("[data-form-builder]")).toBeNull()
    expect(navigation.fullPath).toBe("/admin/plantilla-silabo")
  })

  it("las tarjetas listan las secciones con sus campos, incluso el que no tiene nombre", async () => {
    await mountPage()
    await startEditing()

    expect(one<HTMLInputElement>('[data-section-card="section-1"] [data-section-title]').value).toBe("Descripción de la asignatura")
    expect(card("field-1").querySelector<HTMLInputElement>("[data-card-name]")!.value).toBe("Descripción")
    expect(card("field-2").querySelector<HTMLInputElement>("[data-card-name]")!.value).toBe("")
  })

  it("«Contenido predefinido» no está en el Formulario: con contenidos guardados, la pregunta no tiene «Más ajustes…»", async () => {
    const content = { type: "doc" as const, content: [{ type: "paragraph", content: [{ type: "text", text: "Texto guardado" }] }] }
    vi.mocked(getTemplate).mockResolvedValue({ ...payload, presets: [{ key: "guardado", field_key: "descripcion", label: "Texto guardado", quien_llena: "carrera", content }] })
    await mountPage()
    await startEditing()

    fireEvent.pointerDown(card("field-1"))
    fireEvent.keyDown(card("field-1").querySelector("[data-card-settings-open]")!, { key: "Enter" })
    await settle()
    expect([...body().querySelectorAll('[role^="menuitem"]')].map((item) => item.textContent?.trim())).toEqual(["Obligatoria", "Ayuda para el docente", "Texto inicial", "Duplicar", "Eliminar"])
    expect(body().textContent).not.toContain("Contenido predefinido")
  })

  it("al editar va la cabecera de siempre: a la izquierda volver y el título, y a la derecha «Ver como docente» y «Guardar», sin «Ajustes», «Más» ni tema", async () => {
    await mountPage()
    expect(one('[data-tour="page-header"]').className).not.toContain("hidden")
    expect(one("h1").textContent).toBe("Plantilla de sílabo")
    await startEditing()

    expect(one('[data-tour="page-header"]').className).toContain("hidden")
    expect(topBar().querySelector("h1")!.textContent).toBe("Formulario")
    const actions = one('[data-form-topbar] [role="group"][aria-label="Acciones de la plantilla"]')
    expect(buttons(actions).map((button) => button.textContent?.trim())).toEqual(["Ver como docente", "Guardar"])
    const left = buttons(topBar()).filter((button) => !actions.contains(button))
    expect(left.map((button) => button.getAttribute("aria-label") ?? button.textContent?.trim())).toEqual(["Volver"])
    expect(buttonWithText("Más", topBar())).toBeUndefined()
    expect(buttons(body()).filter((button) => button.textContent?.trim() === "Ver como docente")).toHaveLength(1)
    expect(body().querySelector('button[aria-label^="Tema visual"]')).toBeNull()
    expect(one("[data-save-status]").className).toContain("sr-only")

    await click(buttonWithText("Volver", topBar()))
    expectHome()
  })

  it("«Volver» sin cambios vuelve a las opciones sin guardar nada", async () => {
    vi.mocked(previewTemplateForm).mockClear()
    await mountPage()
    await startEditing()

    await click(buttonWithText("Volver", topBar()))

    expectHome()
    for (const [name, request] of Object.entries({ previewTemplateForm, saveTemplateForm })) expect(request, name).not.toHaveBeenCalled()
  })

  it("«Volver» con cambios avisa «Hay cambios sin guardar» y, al descartarlos, vuelve a las opciones sin guardar", async () => {
    await mountPage()
    await startEditing()
    await rename("field-1", "Resumen")
    expect(one("[data-save-status]").textContent).toBe("Cambios sin guardar")

    await click(buttonWithText("Volver", topBar()))
    const dialog = one('[role="alertdialog"], [role="dialog"]')
    expect(dialog.textContent).toContain("Hay cambios sin guardar")
    expect(body().querySelector("[data-form-builder]")).not.toBeNull()

    await click(buttonWithText("Volver y descartar cambios", dialog))
    expectHome()
    expect(saveTemplateForm).not.toHaveBeenCalled()
  })

  it("salir de la pantalla con cambios sin guardar pide confirmación", async () => {
    await mountPage()
    await startEditing()
    await rename("field-1", "Resumen")
    const link = document.createElement("a")
    link.href = "/admin/usuarios"
    link.textContent = "Usuarios"
    body().appendChild(link)

    await click(link)
    const dialog = one('[role="alertdialog"], [role="dialog"]')
    expect(dialog.textContent).toContain("Hay cambios sin guardar")
    expect(navigation.push).not.toHaveBeenCalled()

    await click(buttonWithText("Salir y descartar cambios", dialog))
    expect(navigation.push).toHaveBeenCalledWith("/admin/usuarios")
    link.remove()
  })

  it.each([
    ["F5", { key: "F5" }],
    ["Ctrl+R", { key: "r", ctrlKey: true }],
  ])("%s con cambios sin guardar pregunta con el aviso del sistema, no con el del navegador", async (_name, keys) => {
    vi.mocked(reloadPage).mockReset()
    await mountPage()
    await startEditing()
    expect(fireEvent.keyDown(document.body, keys)).toBe(true)
    await rename("field-1", "Otro nombre")
    await rename("field-2", "Notas")

    expect(fireEvent.keyDown(document.body, keys)).toBe(false)
    await settle()
    expect(one('[role="dialog"]').textContent).toContain("¿Recargar la página?")
    await click(buttonWithText("Cancelar", one('[role="dialog"]')))
    expect(reloadPage).not.toHaveBeenCalled()

    fireEvent.keyDown(document.body, keys)
    await settle()
    await click(buttonWithText("Recargar sin guardar", one('[role="dialog"]')))
    expect(reloadPage).toHaveBeenCalledTimes(1)
    expect(saveTemplateForm).not.toHaveBeenCalled()
  })

  it("«Guardar y recargar» recarga solo cuando ya guardó", async () => {
    vi.mocked(reloadPage).mockReset()
    await mountPage()
    await startEditing()
    await rename("field-1", "Otro nombre")
    await rename("field-2", "Notas")
    fireEvent.keyDown(document.body, { key: "F5" })
    await settle()
    await click(buttonWithText("Guardar y recargar", one('[role="dialog"]')))
    await settle(12)

    expect(saveTemplateForm).toHaveBeenCalledTimes(1)
    expect(reloadPage).toHaveBeenCalledTimes(1)
  })

  it("«Guardar» guarda el borrador y sigue en el editor con la plantilla guardada", async () => {
    const savedField = { ...payload.template!.sections[0]!.fields[0]!, label: "Resumen" }
    const saved = { ...payload, template: { ...payload.template!, sections: [{ ...payload.template!.sections[0]!, fields: [savedField, ...payload.template!.sections[0]!.fields.slice(1)] }] } }
    vi.mocked(getTemplate).mockReset().mockResolvedValueOnce(payload).mockResolvedValue(saved)
    await mountPage()
    await startEditing()
    await rename("field-1", "Resumen")
    await rename("field-2", "Notas")

    await click(buttonWithText("Guardar", topBar()))

    expect(saveTemplateForm).toHaveBeenCalledTimes(1)
    expect(vi.mocked(saveTemplateForm).mock.calls[0]![1].secciones[0]!.preguntas[0]).toMatchObject({ clave: "descripcion", nombre: "Resumen" })
    expect(body().querySelector("[data-form-builder]")).not.toBeNull()
    expect(navigation.fullPath).toBe("/admin/plantilla-silabo/formulario")
    expect(one("[data-save-status]").textContent).toBe("Guardado")
    const name = card("field-1").querySelector<HTMLInputElement>("[data-card-name]")!
    expect(name.value).toBe("Resumen")
    expect(name.disabled).toBe(false)
  })

  it("después de guardar, una carga anterior que sigue en curso no tapa la plantilla guardada", async () => {
    const savedField = { ...payload.template!.sections[0]!.fields[0]!, label: "Resumen" }
    const saved = { ...payload, template: { ...payload.template!, sections: [{ ...payload.template!.sections[0]!, fields: [savedField, ...payload.template!.sections[0]!.fields.slice(1)] }] } }
    let finishOldLoad: (value: TemplatePayload) => void = () => {}
    const oldLoad = new Promise<TemplatePayload>((resolve) => {
      finishOldLoad = resolve
    })
    vi.mocked(getTemplate).mockReset().mockResolvedValueOnce(payload).mockReturnValueOnce(oldLoad).mockResolvedValue(saved)
    await mountPage()
    await startEditing()
    await rename("field-1", "Resumen")
    await rename("field-2", "Notas")
    act(() => {
      window.dispatchEvent(new CustomEvent("silabos:template-changed"))
    })

    await click(buttonWithText("Guardar", topBar()))
    await act(async () => finishOldLoad(payload))
    await settle()

    expect(saveTemplateForm).toHaveBeenCalledTimes(1)
    expect(getTemplate).toHaveBeenCalledTimes(3)
    expect(one("[data-save-status]").textContent).toBe("Guardado")
    const name = card("field-1").querySelector<HTMLInputElement>("[data-card-name]")!
    expect(name.value).toBe("Resumen")
    expect(name.disabled).toBe(false)
    expect(body().textContent).not.toContain("No se pudo cargar la plantilla")
  })

  it("al editar, «Ver como docente» lleva a la página de la vista del docente", async () => {
    vi.mocked(previewTemplateForm).mockResolvedValue({ sections: [] } as never)
    await mountPage()
    await startEditing()

    await click(buttonWithText("Ver como docente"))

    expect(navigation.fullPath).toBe("/admin/plantilla-silabo/vista-docente")
    expect(body().querySelector("[data-form-builder]")).toBeNull()
    expect(body().querySelector("h1")?.textContent).toBe("Vista previa")
  })

  it("«Ver formato» trae «Editar documento», que lleva al documento", async () => {
    await mountPage()
    await click(choice("formato"))

    await click(buttonWithText("Editar documento"))

    expect(navigation.fullPath).toBe("/admin/plantilla-silabo/documento")
    expect(body().querySelector("[data-template-view]")).toBeNull()
  })

  it("la vista previa del docente trae «Editar formulario», que lleva al formulario", async () => {
    vi.mocked(previewTemplateForm).mockResolvedValue({ sections: [] } as never)
    await mountPage()
    await click(choice("docente"))

    await click(buttonWithText("Editar formulario"))

    expect(navigation.fullPath).toBe("/admin/plantilla-silabo/formulario")
    expect(body().querySelector("[data-form-builder]")).not.toBeNull()
  })

  it("«Ver como docente» oculta el menú lateral y «Volver» lo devuelve", async () => {
    vi.mocked(previewTemplateForm).mockResolvedValue({ sections: [] } as never)
    await mountPage()
    expect(templateEditorState.open.value).toBe(false)

    await click(choice("docente"))
    expect(templateEditorState.open.value).toBe(true)

    await click(buttonWithText("Volver"))
    expect(templateEditorState.open.value).toBe(false)
  })

  it("al editar con cambios, «Ver como docente» avisa antes de salir y no se va si se sigue editando", async () => {
    vi.mocked(previewTemplateForm).mockResolvedValue({ sections: [] } as never)
    await mountPage()
    await startEditing()
    await rename("field-1", "Resumen")

    await click(buttonWithText("Ver como docente"))
    const dialog = one('[role="alertdialog"], [role="dialog"]')
    expect(dialog.textContent).toContain("Hay cambios sin guardar")
    expect(navigation.fullPath).toBe("/admin/plantilla-silabo/formulario")

    await click(buttonWithText("Seguir editando", dialog))
    expect(body().querySelector("[data-form-builder]")).not.toBeNull()

    await click(buttonWithText("Ver como docente"))
    await click(buttonWithText("Volver y descartar cambios", one('[role="alertdialog"], [role="dialog"]')))
    expect(navigation.fullPath).toBe("/admin/plantilla-silabo/vista-docente")
    expect(saveTemplateForm).not.toHaveBeenCalled()
  })

  it("«Ver como docente» deja elegir qué caso ver en cada pregunta que responde el sistema, dentro de su sección y solo ahí", async () => {
    const doc = { type: "doc" as const, content: [{ type: "paragraph" }] }
    const answer = { type: "doc" as const, content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "una", id: "practicas", options: [{ const: "o1", title: "Sí" }, { const: "o2", title: "No" }], value: null } as never }] }] }
    const fields = [
      { id: "f-practicas", key: "practicas", label: "Prácticas", quien_llena: "carrera" as const, content: answer, segun: { dato: "horas_practicas", regla: "diferente" as const, valor: "0" } },
      { id: "f-con", key: "con", label: "Con prácticas", quien_llena: "carrera" as const, content: doc, show_if: { response: "practicas", options: ["o1"] } },
      { id: "f-sin", key: "sin", label: "Sin prácticas", quien_llena: "carrera" as const, content: doc, show_if: { response: "practicas", options: ["o2"] } },
    ]
    const sections = [{ ...payload.template!.sections[0]!, fields }]
    vi.mocked(getTemplate).mockResolvedValue({ ...payload, variables: [{ key: "horas_practicas", label: "Horas de prácticas (APE)", sample: "16" }], template: { ...payload.template!, sections } })
    const formulario = formFromSections(sections as never)
    vi.mocked(getTemplateForm).mockResolvedValue({ formulario, variables_sistema: [], tiene_documento: false })
    vi.mocked(previewTemplateForm).mockReset().mockResolvedValue({ sections: [{ id: "s-1", key: formulario.secciones[0]!.clave, title: "Evaluación", description: null, orientation: "portrait", fields: [{ id: "f-con", key: "con", label: "Con prácticas", quien_llena: "carrera", teacher_editable: true, required: false, value: doc, document: doc }] }, { id: "s-2", key: "otra", title: "Bibliografía", description: null, orientation: "portrait", fields: [{ id: "f-otra", key: "libros", label: "Libros", quien_llena: "carrera", teacher_editable: true, required: false, value: doc, document: doc }] }] } as never)
    await mountPage()

    await click(choice("docente"))
    const sent = (): string[] => vi.mocked(previewTemplateForm).mock.lastCall![1].secciones[0]!.preguntas.map((question) => question.clave)
    const rule = one("[data-teacher-rule='practicas']")
    const option = (label: string): HTMLElement => [...rule.querySelectorAll<HTMLElement>('[role="radio"]')].find((item) => item.textContent?.trim() === label)!
    expect(sent()).toEqual(["con"])
    expect(rule.textContent).toContain("Prácticas")
    expect([option("Sí").getAttribute("aria-checked"), option("No").getAttribute("aria-checked")]).toEqual(["true", "false"])

    await click(option("No"))
    expect(sent()).toEqual(["sin"])
    expect(one("[data-teacher-rule='practicas'] [aria-checked='true']").textContent?.trim()).toBe("No")

    fireEvent.mouseDown([...body().querySelectorAll<HTMLElement>('[role="tab"]')].find((tab) => tab.textContent?.includes("Bibliografía"))!, { button: 0 })
    await settle()
    expect(one("section.teacher-form h2").textContent).toBe("Bibliografía")
    expect(body().querySelector("[data-teacher-rules]")).toBeNull()
  })

  it("«Ver como docente» muestra el formulario del docente con la plantilla guardada, y se puede volver", async () => {
    const doc = { type: "doc" as const, content: [{ type: "paragraph" }] }
    const formulario = { secciones: [] }
    vi.mocked(getTemplateForm).mockResolvedValue({ formulario, variables_sistema: [], tiene_documento: false })
    vi.mocked(previewTemplateForm).mockResolvedValue({
      sections: [
        {
          id: "section-1",
          key: "descripcion",
          title: "Descripción de la asignatura",
          description: null,
          orientation: "portrait",
          fields: [{ id: "field-1", key: "descripcion", label: "Descripción", quien_llena: "carrera", teacher_editable: true, required: true, value: doc, document: doc }],
        },
      ],
    } as never)
    await mountPage()

    await click(choice("docente"))
    expect(navigation.fullPath).toBe("/admin/plantilla-silabo/vista-docente")
    expect(getTemplateForm).toHaveBeenCalledWith("template-1")
    expect(previewTemplateForm).toHaveBeenCalledWith("template-1", formulario)
    expect(body().querySelector("h1")?.textContent).toBe("Vista previa")
    expect(body().querySelector('[role="alert"]')).toBeNull()
    expect([...body().querySelectorAll("p")].some((paragraph) => paragraph.textContent === "Así verá el formulario el docente. Lo que escriba aquí no se guarda")).toBe(true)
    expect(one("section.teacher-form").textContent).toContain("Descripción")
    expect(body().querySelector("[data-template-home], [data-template-view]")).toBeNull()

    await click(buttonWithText("Volver"))
    expectHome()
  })

  it("no ofrece el asistente de la plantilla: ni al ver ni en las tarjetas", async () => {
    const noAssistant = (): void => {
      expect(buttonWithText("Asistente IA")).toBeUndefined()
      expect(body().querySelector('[data-tour="template-assistant"]')).toBeNull()
      expect(body().querySelector('aside[aria-label="Asistente IA"]')).toBeNull()
    }
    await mountPage()
    noAssistant()
    await startEditing()
    expect(body().querySelector("[data-form-builder]")).not.toBeNull()
    noAssistant()
  })

  it("no tiene pestañas, «Personalizar plantilla» ni nada que subir", async () => {
    await mountPage()

    expect(body().querySelector('[role="tab"]')).toBeNull()
    expect(body().textContent).not.toContain("Personalizar plantilla")
    expect(body().textContent).not.toContain("Vista previa")
    expect(body().textContent).not.toContain("Cambiar logo")
    expect(body().querySelector('input[type="file"]')).toBeNull()
  })

  it("pone la hoja directo sobre el fondo de la página, sin contenedor gris", async () => {
    navigation.reset("/admin/plantilla-silabo/formato")
    await mountPage()

    const view = one("[data-template-view]")
    expect(body().querySelector(".template-stage")).toBeNull()
    expect([...view.classList].some((name) => /^(bg-|rounded|p-|px-|py-)/.test(name))).toBe(false)
    expect(view.getAttribute("aria-label")).toBe("Documento de la plantilla")
  })

  it("no muestra el aviso «Plantilla modificada durante la pausa», ni aunque llegue el dato de antes", async () => {
    vi.mocked(getTemplate).mockResolvedValue({ ...payload, templateChangedDuringPause: true } as TemplatePayload)
    await mountPage()

    expect(body().textContent).not.toContain("Plantilla modificada durante la pausa")
    expect(body().textContent).not.toContain("Al reanudar el proceso se pide confirmar")
  })

  it("sincroniza una mutación sin desmontar la hoja", async () => {
    navigation.reset("/admin/plantilla-silabo/formato")
    vi.mocked(getTemplate).mockReset()
    vi.mocked(getTemplate)
      .mockResolvedValueOnce(payload)
      .mockResolvedValueOnce({ ...payload, template: { ...payload.template!, titleBlock: { text: "OTRO TÍTULO" } } })
    await mountPage()

    const shown = sheet()
    act(() => {
      window.dispatchEvent(new CustomEvent("silabos:template-changed"))
    })
    await settle()

    expect(getTemplate).toHaveBeenCalledTimes(2)
    expect(sheet()).toBe(shown)
  })

  it("con un proceso de sílabos abierto no se puede editar, solo ver, y «¿Por qué?» lo explica", async () => {
    vi.mocked(getTemplate).mockResolvedValue(locked)
    await mountPage()

    expect(body().textContent).toContain("Edición bloqueada")
    expect(body().textContent).not.toContain("la plantilla no se puede cambiar")
    expect(["formulario", "documento", "docente", "formato"].map((id) => choice(id).disabled)).toEqual([true, true, false, false])

    await click(buttonWithText("¿Por qué?"))
    expect(one('[role="dialog"]').textContent).toContain("Los docentes ya están llenando sus sílabos con la plantilla")
    expect(body().querySelector("[data-form-builder]")).toBeNull()
  })

  it("no ofrece un botón aparte para lo que lee la IA, con o sin un proceso abierto", async () => {
    const view = await mountPage()
    expect(buttonWithText("Lo que lee la IA")).toBeUndefined()
    view.unmount()

    vi.mocked(getTemplate).mockResolvedValue(locked)
    await mountPage()
    expect(buttonWithText("Lo que lee la IA")).toBeUndefined()
    expect(choice("formulario").disabled).toBe(true)
  })

  it("«Ver como docente» lleva el icono de un ojo", async () => {
    await mountPage()

    expect(choice("docente").querySelector("svg.lucide-eye")).not.toBeNull()
  })

  it("crea sola la plantilla vacía si no existe y muestra las opciones", async () => {
    vi.mocked(getTemplate)
      .mockReset()
      .mockResolvedValueOnce({ processLock: null, template: null })
      .mockResolvedValueOnce({ ...payload, template: { ...payload.template!, sections: [] } })
    vi.mocked(createTemplate).mockReset().mockResolvedValue({ message: "Plantilla vacía creada.", template_id: "template-1" })

    await mountPage()

    expect(createTemplate).toHaveBeenCalledTimes(1)
    expectHome()
    expect(body().textContent).not.toContain("Esta hoja está en blanco")
    expect(body().querySelector('button[aria-label="Restablecer a plantilla oficial"]')).toBeNull()
    expect(body().querySelector('button[aria-label="Borrar la plantilla"]')).toBeNull()
    expect(body().querySelector('button[aria-label="Exportar JSON"]')).toBeNull()
    expect(body().querySelector('button[aria-label="Editar JSON"]')).toBeNull()
  })

  it("mientras carga muestra el título y las cuatro opciones, o la hoja si se está viendo el formato", async () => {
    vi.mocked(getTemplate).mockReset().mockReturnValue(new Promise(() => {}))
    const first = await mountPage()
    expect(body().querySelector('[data-skeleton="page-title"]')).not.toBeNull()
    expect(one('[data-skeleton="template-home"]').children).toHaveLength(4)
    first.unmount()

    navigation.reset("/admin/plantilla-silabo/formato")
    await mountPage()
    expect(body().querySelectorAll('[data-skeleton="template-page"]').length).toBeGreaterThan(0)
    expect(body().querySelectorAll('[data-skeleton="template-example-modes"]')).toHaveLength(1)
    expect(body().querySelector('[data-skeleton="template-home"], [data-form-builder]')).toBeNull()
  })

  it("cada paso de la guía señala algo de la pantalla: las opciones al entrar, la barra y las tarjetas al editar", async () => {
    const steps = screenTours["/admin/plantilla-silabo"] ?? []
    const shown = (selector: string): boolean => {
      const element = body().querySelector(selector)
      return element !== null && element.closest("[hidden]") === null
    }
    await mountPage()
    const viewing = steps.filter((step) => shown(step.selector)).map((step) => step.title)
    await startEditing()
    await click(one("[data-section-toggle]"))
    const editing = steps.filter((step) => shown(step.selector)).map((step) => step.title)

    expect(viewing).toEqual(["Editar formulario", "Editar documento", "Ver como docente", "Ver formato"])
    expect(editing).toEqual(["Ver como docente", "Volver", "Tarjetas", "Contraer", "Mover", "Tipo de respuesta", "Ajustes", "Agregar", "Guardar"])
    expect(steps.filter((step) => !viewing.includes(step.title) && !editing.includes(step.title))).toEqual([])
  })
})
