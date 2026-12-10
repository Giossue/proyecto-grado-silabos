import { act, fireEvent } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getSession } from "@/api/session"
import { checkTemplateDraft, createTemplate, getTemplate, getTemplateAiPermissions, getTemplateDraftImpact, getTemplateForm, getTemplateJson, getTemplateTeacherPreview, importTemplateJson, saveTemplateForm, previewTemplateDraft, uploadTemplateLogo, type TemplateDraftPayload, type TemplatePayload } from "@/api/template"
import { TemplateFormBuilder } from "@/components/domain/configuration/TemplateFormBuilder"
import { openTemplateSettings } from "@/components/domain/configuration/templateBuilderTesting"
import { screenTours } from "@/lib/screenTours"
import { navigation } from "@/test/nextNavigation"
import { renderWithProviders } from "@/test/render"
import AdminTemplatePage from "./AdminTemplatePage"

vi.mock("next/navigation", () => import("@/test/nextNavigation"))
vi.mock("@/api/session", () => ({ getSession: vi.fn() }))
vi.mock("@/api/template", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/template")>()),
  getTemplate: vi.fn(),
  createTemplate: vi.fn(),
  getTemplateJson: vi.fn(),
  getTemplateTeacherPreview: vi.fn(),
  previewTemplateDraft: vi.fn(),
  checkTemplateDraft: vi.fn(),
  getTemplateDraftImpact: vi.fn(),
  importTemplateJson: vi.fn(),
  getTemplateForm: vi.fn(),
  getTemplateAiPermissions: vi.fn(),
  saveTemplateForm: vi.fn(),
  uploadTemplateLogo: vi.fn(),
}))
vi.mock("@/components/domain/configuration/TemplateFormBuilder", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/domain/configuration/TemplateFormBuilder")>()
  return { ...actual, TemplateFormBuilder: vi.fn(actual.TemplateFormBuilder) }
})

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
          { id: "field-1", key: "descripcion", label: "Descripción", quien_llena: "carrera", content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Texto de la descripción" }] }] } },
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

const startEditing = async (): Promise<void> => {
  await click(buttonWithText("Editar"))
}

const expectReadOnlyView = (title = "PROGRAMA DE ASIGNATURA (SÍLABO)"): void => {
  expect(body().querySelector("[data-form-builder]")).toBeNull()
  expect(one("[data-form-preview] [data-sheet] .template-sheet-title").textContent).toBe(title)
  expect(one('[data-tour="page-header"]').className).not.toContain("hidden")
  expect(buttonWithText("Editar")).toBeDefined()
}

describe("AdminTemplatePage", () => {
  beforeEach(() => {
    navigation.reset("/admin/plantilla")
    vi.mocked(getSession).mockResolvedValue({
      user: { id: "admin-1", name: "Administración", email: "admin@ueb.edu.ec", email_verified: true, can_edit_identity: true },
      active_role: { id: "role-1", code: "administrador", career_id: null, career_name: null },
      available_roles: [],
    } as never)
    vi.mocked(getTemplate).mockReset()
    vi.mocked(getTemplate).mockResolvedValue(payload)
    vi.mocked(checkTemplateDraft).mockResolvedValue({ problems: [] })
    vi.mocked(getTemplateDraftImpact).mockReset().mockResolvedValue({ affected: false, in_progress: 0, keep: 0, lose: 0, back_to_draft: 0, careers: [] })
    vi.mocked(importTemplateJson).mockReset().mockResolvedValue({ message: "ok" })
    vi.mocked(getTemplateForm).mockReset().mockResolvedValue({ formulario: { secciones: [] }, documento: { type: "doc", content: [] }, variables_sistema: [] })
    vi.mocked(getTemplateAiPermissions).mockReset().mockResolvedValue({ fields: [] })
    vi.mocked(saveTemplateForm).mockReset().mockResolvedValue({ message: "ok", formulario: { secciones: [] } })
    vi.mocked(TemplateFormBuilder).mockClear()
  })

  it("sin editar muestra la hoja Word de la plantilla guardada, igual que la vista previa, y no monta la hoja editable", async () => {
    await mountPage()

    const preview = one("[data-form-preview]")
    expect(preview.querySelector("[data-sheet] .template-sheet-title")!.textContent).toBe("PROGRAMA DE ASIGNATURA (SÍLABO)")
    expect([...preview.querySelectorAll("[data-sheet] h3")].map((title) => title.textContent)).toEqual(["Descripción de la asignatura"])
    expect(preview.querySelector('[data-field="field-1"]')!.textContent).toContain("Texto de la descripción")
    expect(preview.querySelector('[data-sheet] img[alt="Logo de la universidad"]')!.getAttribute("src")).toBe("/logo.png")
    expect(body().querySelector("[data-form-builder]")).toBeNull()
    expect(body().querySelector('[aria-label="Constructor visual de la plantilla del sílabo"]')).toBeNull()
  })

  it("«Editar» abre las tarjetas directamente, sin el selector «Hoja | Tarjetas» ni la hoja editable", async () => {
    await mountPage()
    await startEditing()

    expect(body().querySelector("[data-form-builder]")).not.toBeNull()
    expect([...body().querySelectorAll("[data-field-card]")].map((item) => item.getAttribute("data-field-card"))).toEqual(["field-1", "field-2"])
    expect(body().querySelector("[data-view-switch]")).toBeNull()
    expect(body().querySelector("[data-template-ribbon]")).toBeNull()
    expect(body().querySelector("[data-form-preview]")).toBeNull()
    expect(body().textContent).not.toMatch(/Vista:\s*Hoja/)
  })

  it("la edición queda en la dirección: al recargar sigue en las tarjetas, y «Volver» la quita", async () => {
    const first = await mountPage()
    await startEditing()
    expect(navigation.fullPath).toBe("/admin/plantilla?editar=1")
    first.unmount()

    await mountPage()
    expect(body().querySelector("[data-form-builder]")).not.toBeNull()
    await click(buttonWithText("Volver", topBar()))
    expectReadOnlyView()
    expect(navigation.fullPath).toBe("/admin/plantilla")
  })

  it("con un proceso de sílabos abierto, «?editar=1» no abre las tarjetas y se quita de la dirección", async () => {
    navigation.reset("/admin/plantilla?editar=1")
    vi.mocked(getTemplate).mockResolvedValue(locked)
    await mountPage()

    expect(body().querySelector("[data-form-builder]")).toBeNull()
    expect(navigation.fullPath).toBe("/admin/plantilla")
  })

  it("pasa a las tarjetas qué tablas repetibles se pueden abrir en el diseñador", async () => {
    const blockDesigns = { unidades: { design: null, reason: "Tiene listas o grupos dentro de cada fila. Para cambiarla use la pestaña «Código»." } }
    vi.mocked(getTemplate).mockResolvedValue({ ...payload, blockDesigns })
    await mountPage()
    await startEditing()

    expect(vi.mocked(TemplateFormBuilder).mock.lastCall![0].blockDesigns).toEqual(blockDesigns)
  })

  it("las tarjetas listan las secciones con sus campos, incluso el que no tiene nombre", async () => {
    await mountPage()
    await startEditing()

    expect(one<HTMLInputElement>('[data-section-card="section-1"] [data-section-title]').value).toBe("Descripción de la asignatura")
    expect(card("field-1").querySelector<HTMLInputElement>("[data-card-name]")!.value).toBe("Descripción")
    expect(card("field-2").querySelector<HTMLInputElement>("[data-card-name]")!.value).toBe("")
  })

  it("al editar no hay título ni barra de encabezado: la barra lleva a la izquierda volver, «Deshacer» y «Rehacer» como iconos, y a la derecha «Ajustes», sin «Más» ni tema", async () => {
    await mountPage()
    expect(one('[data-tour="page-header"]').className).not.toContain("hidden")
    expect(one("h1").textContent).toBe("Plantilla de sílabo")
    await startEditing()

    expect(one('[data-tour="page-header"]').className).toContain("hidden")
    expect(topBar().className).toContain("top-0")
    const actions = one('[data-form-topbar] [role="group"][aria-label="Acciones de la plantilla"]')
    expect(buttons(actions).map((button) => button.textContent?.trim())).toEqual(["Ajustes", "Vista previa", "Ver como docente", "Guardar"])
    const left = buttons(topBar()).filter((button) => !actions.contains(button))
    expect(left.map((button) => button.getAttribute("aria-label") ?? button.textContent?.trim())).toEqual(["Volver", "Deshacer", "Rehacer"])
    expect(left.slice(1).map((button) => button.textContent?.trim())).toEqual(["", ""])
    expect(buttonWithText("Más", topBar())).toBeUndefined()
    expect(buttons(body()).filter((button) => button.textContent?.trim() === "Ver como docente")).toHaveLength(1)
    expect(body().querySelector('button[aria-label^="Tema visual"]')).toBeNull()
    expect(one("[data-save-status]").className).toContain("sr-only")

    await click(buttonWithText("Volver", topBar()))
    expectReadOnlyView()
  })

  it("«Volver» sin cambios vuelve a la hoja sin guardar nada; la revisión solo lee la plantilla tal cual", async () => {
    vi.mocked(checkTemplateDraft).mockClear()
    vi.mocked(previewTemplateDraft).mockClear()
    await mountPage()
    await startEditing()
    await new Promise((resolve) => setTimeout(resolve, 1200))
    await settle()

    await click(buttonWithText("Volver", topBar()))

    expectReadOnlyView()
    for (const [name, request] of Object.entries({ previewTemplateDraft, getTemplateDraftImpact, importTemplateJson })) expect(request, name).not.toHaveBeenCalled()
    const fieldsOf = (sections: { fields: { key: string; label: string; content: unknown }[] }[]) => sections.flatMap((section) => section.fields.map(({ key, label, content }) => ({ key, label, content })))
    for (const [, sent] of vi.mocked(checkTemplateDraft).mock.calls) expect(fieldsOf((sent as TemplateDraftPayload).sections)).toEqual(fieldsOf(payload.template!.sections))
  })

  it("«Volver» con cambios avisa «Hay cambios sin guardar» y, al descartarlos, vuelve a la hoja sin guardar", async () => {
    await mountPage()
    await startEditing()
    await rename("field-1", "Resumen")
    expect(one("[data-save-status]").textContent).toBe("Cambios sin guardar")

    await click(buttonWithText("Volver", topBar()))
    const dialog = one('[role="alertdialog"], [role="dialog"]')
    expect(dialog.textContent).toContain("Hay cambios sin guardar")
    expect(body().querySelector("[data-form-builder]")).not.toBeNull()

    await click(buttonWithText("Volver y descartar cambios", dialog))
    expectReadOnlyView()
    expect(one('[data-field="field-1"]').textContent).toContain("Descripción")
    expect(importTemplateJson).not.toHaveBeenCalled()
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

  it("«Guardar» guarda el borrador y sigue en el editor con la plantilla guardada", async () => {
    const savedField = { ...payload.template!.sections[0]!.fields[0]!, label: "Resumen" }
    const saved = { ...payload, template: { ...payload.template!, sections: [{ ...payload.template!.sections[0]!, fields: [savedField, ...payload.template!.sections[0]!.fields.slice(1)] }] } }
    vi.mocked(getTemplate).mockReset().mockResolvedValueOnce(payload).mockResolvedValue(saved)
    await mountPage()
    await startEditing()
    await rename("field-1", "Resumen")
    await rename("field-2", "Notas")

    await click(buttonWithText("Guardar", topBar()))

    expect(importTemplateJson).toHaveBeenCalledTimes(1)
    expect((vi.mocked(importTemplateJson).mock.calls[0]![1] as TemplateDraftPayload).sections[0]!.fields[0]).toMatchObject({ key: "descripcion", label: "Resumen" })
    expect(body().querySelector("[data-form-builder]")).not.toBeNull()
    expect(navigation.fullPath).toBe("/admin/plantilla?editar=1")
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

    expect(importTemplateJson).toHaveBeenCalledTimes(1)
    expect(getTemplate).toHaveBeenCalledTimes(3)
    expect(one("[data-save-status]").textContent).toBe("Guardado")
    const name = card("field-1").querySelector<HTMLInputElement>("[data-card-name]")!
    expect(name.value).toBe("Resumen")
    expect(name.disabled).toBe(false)
    expect(body().textContent).not.toContain("No se pudo cargar la plantilla")
  })

  it("un logo cambiado en «Diseño» de «Ajustes» se ve en la hoja al volver", async () => {
    vi.mocked(uploadTemplateLogo).mockResolvedValue({ message: "ok", logo: "/logo.png?v=2" })
    vi.mocked(getTemplate).mockReset().mockResolvedValueOnce(payload).mockResolvedValue({ ...payload, logos: { ...payload.logos!, institution: "/logo.png?v=2" } })
    await mountPage()
    await startEditing()

    await openTemplateSettings("Diseño")
    fireEvent.change(one('[role="dialog"] input[type="file"][aria-label="Cambiar el logo de la universidad"]'), { target: { files: [new File(["png"], "logo.png", { type: "image/png" })] } })
    await settle()
    await click(buttonWithText("Listo", one('[role="dialog"]')))
    await click(buttonWithText("Volver", topBar()))

    expectReadOnlyView()
    expect(one('[data-sheet] img[alt="Logo de la universidad"]').getAttribute("src")).toBe("/logo.png?v=2")
  })

  it("al editar, «Ver como docente» muestra el formulario del borrador sin guardar", async () => {
    const doc = { type: "doc" as const, content: [{ type: "paragraph" }] }
    vi.mocked(previewTemplateDraft).mockResolvedValue({
      sheets: [],
      sections: [
        {
          id: "nuevo",
          key: "descripcion",
          title: "Descripción del borrador",
          description: null,
          orientation: "portrait",
          fields: [{ id: "nuevo-1", key: "descripcion", label: "Descripción", quien_llena: "carrera", teacher_editable: true, required: true, value: doc, document: doc }],
        },
      ],
    } as never)
    vi.mocked(getTemplateTeacherPreview).mockClear()
    await mountPage()
    await startEditing()

    await click(buttonWithText("Ver como docente"))

    expect(getTemplateTeacherPreview).not.toHaveBeenCalled()
    expect(previewTemplateDraft).toHaveBeenCalledWith(
      "template-1",
      expect.objectContaining({ version: 1, title: "PROGRAMA DE ASIGNATURA (SÍLABO)", sections: [expect.objectContaining({ key: "descripcion" })] }),
    )
    expect(body().textContent).toContain("Vista de prueba del borrador sin guardar")
    expect(one("section.teacher-form").textContent).toContain("Descripción del borrador")
    expect(body().querySelector("[data-field-card]")).toBeNull()

    await click(buttonWithText("Volver a editar"))
    expect(body().querySelector("section.teacher-form")).toBeNull()
    expect(buttonWithText("Ver como docente")).toBeDefined()
    expect(body().querySelectorAll("[data-field-card]")).toHaveLength(2)
  })

  it("«Ver como docente» cambia la hoja por el formulario del docente con la plantilla guardada, y se puede volver", async () => {
    const doc = { type: "doc" as const, content: [{ type: "paragraph" }] }
    vi.mocked(getTemplateTeacherPreview).mockResolvedValue({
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

    await click(buttonWithText("Ver como docente"))
    expect(getTemplateTeacherPreview).toHaveBeenCalledWith("template-1")
    expect(body().textContent).toContain("Vista de prueba: así verá el formulario el docente. Lo que escriba aquí no se guarda")
    expect(one("section.teacher-form").textContent).toContain("Descripción")
    expect(buttonWithText("Editar")).toBeUndefined()
    expect(body().querySelector("[data-sheet]")).toBeNull()

    await click(buttonWithText("Volver a la plantilla"))
    expect(body().querySelector("section.teacher-form")).toBeNull()
    expect(buttonWithText("Ver como docente")).toBeDefined()
    expectReadOnlyView()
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

  it("no tiene pestañas ni «Personalizar plantilla» y conserva los logos fijos", async () => {
    await mountPage()

    expect(body().querySelector('[role="tab"]')).toBeNull()
    expect(body().textContent).not.toContain("Personalizar plantilla")
    expect(body().textContent).not.toContain("Vista previa")
    expect(one("[data-sheet]").textContent).not.toContain("Cambiar logo")
    expect(body().querySelector('input[type="file"]')).toBeNull()
    expect(one("[data-sheet] h2").classList.contains("template-sheet-title")).toBe(true)
    expect(body().querySelector('[data-field="field-1"] .template-sheet-box')).toBeNull()
  })

  it("pone la hoja directo sobre el fondo de la página, sin contenedor gris", async () => {
    await mountPage()

    const preview = one("[data-form-preview]")
    expect(body().querySelector(".template-stage")).toBeNull()
    expect([...preview.classList].some((name) => /^(bg-|rounded|p-|px-|py-)/.test(name))).toBe(false)
    const scrollRegion = one('[aria-label="Hoja 1 de la plantilla con desplazamiento horizontal"]')
    expect(scrollRegion.classList.contains("overflow-x-auto")).toBe(true)
    expect(scrollRegion.getAttribute("tabindex")).toBe("0")
    expect(scrollRegion.parentElement).toBe(preview)
    expect(one("[data-sheet]").parentElement).toBe(scrollRegion)
  })

  it("avisa que reanudar adapta los sílabos si la plantilla cambió durante la pausa, pero no dentro del editor", async () => {
    vi.mocked(getTemplate).mockResolvedValue({ ...payload, templateChangedDuringPause: true })
    await mountPage()

    expect(body().textContent).toContain("Al reanudar el proceso, los sílabos de este período se adaptan a la plantilla")

    await startEditing()

    expect(body().querySelector("[data-form-builder]")).not.toBeNull()
    expect(body().textContent).not.toContain("Plantilla modificada durante la pausa")
  })

  it("sincroniza una mutación sin desmontar la hoja", async () => {
    vi.mocked(getTemplate).mockReset()
    vi.mocked(getTemplate)
      .mockResolvedValueOnce(payload)
      .mockResolvedValueOnce({ ...payload, template: { ...payload.template!, titleBlock: { text: "OTRO TÍTULO" } } })
    await mountPage()

    const preview = one("[data-form-preview]")
    act(() => {
      window.dispatchEvent(new CustomEvent("silabos:template-changed"))
    })
    await settle()

    expect(getTemplate).toHaveBeenCalledTimes(2)
    expect(one("[data-form-preview]")).toBe(preview)
    expect(one("[data-sheet] .template-sheet-title").textContent).toBe("OTRO TÍTULO")
  })

  it("con un proceso de sílabos abierto, «Editar» queda desactivado y «¿Por qué?» lo explica", async () => {
    vi.mocked(getTemplate).mockResolvedValue(locked)
    await mountPage()

    expect(body().textContent).toContain("Edición bloqueada")
    expect(body().textContent).not.toContain("la plantilla no se puede cambiar")
    expect(buttonWithText("Editar")!.disabled).toBe(true)
    expect(body().querySelector("[data-form-preview] [data-sheet]")).not.toBeNull()

    await click(buttonWithText("¿Por qué?"))
    expect(one('[role="dialog"]').textContent).toContain("No puede editar la plantilla mientras siga abierto")
    expect(body().querySelector("[data-form-builder]")).toBeNull()
  })

  it("no ofrece un botón aparte para lo que lee la IA, con o sin un proceso abierto", async () => {
    const view = await mountPage()
    expect(buttonWithText("Lo que lee la IA")).toBeUndefined()
    view.unmount()

    vi.mocked(getTemplate).mockResolvedValue(locked)
    await mountPage()
    expect(buttonWithText("Lo que lee la IA")).toBeUndefined()
    expect(buttonWithText("Editar")!.disabled).toBe(true)
  })

  it("«Ver como docente» lleva el icono de un ojo", async () => {
    await mountPage()

    expect(buttonWithText("Ver como docente")!.querySelector("svg.lucide-eye")).not.toBeNull()
  })

  it("crea sola la plantilla vacía si no existe y muestra solo el título y los logos", async () => {
    vi.mocked(getTemplate)
      .mockReset()
      .mockResolvedValueOnce({ processLock: null, template: null })
      .mockResolvedValueOnce({ ...payload, template: { ...payload.template!, sections: [] } })
    vi.mocked(createTemplate).mockReset().mockResolvedValue({ message: "Plantilla vacía creada.", template_id: "template-1" })

    await mountPage()

    expect(createTemplate).toHaveBeenCalledTimes(1)
    expect(one("[data-sheet] h2").textContent).toBe("PROGRAMA DE ASIGNATURA (SÍLABO)")
    expect(body().querySelectorAll("[data-sheet] header img")).toHaveLength(2)
    expect(body().querySelector("[data-section]")).toBeNull()
    expect(body().textContent).not.toContain("Esta hoja está en blanco")
    expect(body().querySelector('button[aria-label="Restablecer a plantilla oficial"]')).toBeNull()
    expect(body().querySelector('button[aria-label="Borrar la plantilla"]')).toBeNull()
    expect(body().querySelector('button[aria-label="Exportar JSON"]')).toBeNull()
    expect(body().querySelector('button[aria-label="Editar JSON"]')).toBeNull()
  })

  it("al editar no queda ninguna entrada a «Plantilla como JSON» ni al tema: ni en la barra ni en el «Más» de tarjetas y secciones", async () => {
    await mountPage()
    expect(body().querySelector('[data-tour="template-more"]')).toBeNull()
    await startEditing()

    expect(body().querySelector('[data-tour="template-more"]')).toBeNull()
    for (const trigger of [card("field-1").querySelector("[data-card-more]"), body().querySelector("[data-section-more]")]) {
      expect(trigger).toBeTruthy()
      fireEvent.keyDown(trigger!, { key: "Enter" })
      await settle()
      expect(menuItems().length).toBeGreaterThan(0)
      expect(menuItems()).not.toContain("Plantilla como JSON")
      expect(menuItems()).not.toContain("Tema oscuro")
      fireEvent.keyDown(body().querySelector('[role="menu"]')!, { key: "Escape" })
      await settle()
    }
    expect(getTemplateJson).not.toHaveBeenCalled()
  })

  it("mientras carga muestra el título, los dos botones de la cabecera y la hoja", async () => {
    vi.mocked(getTemplate).mockReset().mockReturnValue(new Promise(() => {}))
    await mountPage()

    expect(body().querySelector('[data-skeleton="page-title"]')).not.toBeNull()
    expect(one('[data-skeleton="page-actions"]').children).toHaveLength(2)
    expect(body().querySelectorAll('[data-skeleton="template-page"]').length).toBeGreaterThan(0)
    expect(body().querySelector("[data-form-builder]")).toBeNull()
  })

  it("la cabecera tiene los mismos dos botones que su esqueleto de carga", async () => {
    await mountPage()

    expect(buttons(one('[data-tour="page-actions"]')).map((button) => button.textContent?.trim()).filter(Boolean)).toEqual(["Ver como docente", "Editar"])
  })

  it("cada paso de la guía señala algo de la pantalla: «Editar» y la hoja sin editar, la barra y las tarjetas al editar", async () => {
    const steps = screenTours["/admin/plantilla"] ?? []
    const shown = (selector: string): boolean => {
      const element = body().querySelector(selector)
      return element !== null && element.closest("[hidden]") === null
    }
    await mountPage()
    const viewing = steps.filter((step) => shown(step.selector)).map((step) => step.title)
    await startEditing()
    const editing = steps.filter((step) => shown(step.selector)).map((step) => step.title)

    expect(viewing).toEqual(["Editar", "La hoja", "Ver como docente"])
    expect(editing).toEqual(["Volver", "Formulario y Documento", "Tarjetas", "Plegar", "Mover", "Tipo de pregunta", "Ajustes", "Agregar", "Ajustes de la plantilla", "Vista previa", "Ver como docente", "Guardar"])
    expect(steps.filter((step) => !viewing.includes(step.title) && !editing.includes(step.title))).toEqual([])
  })
})
