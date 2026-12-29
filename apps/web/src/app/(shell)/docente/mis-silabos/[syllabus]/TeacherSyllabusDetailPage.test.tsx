import { act, fireEvent, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client"
import { copyTeacherSyllabus, getSyllabusVersion, getSyllabusVersions, getTeacherSigningStatement, getTeacherSyllabus, getTeacherSyllabusPdf, restoreSyllabusVersion, saveTeacherAnswer, startTeacherSyllabus, submitTeacherSyllabus, validateTeacherSyllabus, type SyllabusDetail, type SyllabusField } from "@/api/syllabi"
import { PageFrame } from "@/components/domain/PageFrame"
import { SYLLABUS_PREVIEW_KEY } from "@/components/domain/syllabus/syllabusPreview"
import { DIALOG_EXIT_MS } from "@/lib/dialogExit"
import { settlePendingWork } from "@/lib/pendingWork"
import { makeTestP12 } from "@/lib/signature/testCertificate"
import { stableJson } from "@/lib/stableJson"
import { toast } from "@/lib/toast"
import { questionDocument } from "@silabos/shared/lib/formDocuments"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { formQuestionSchema } from "@silabos/shared/schemas/templateForm"
import { handleUnauthorized } from "@/lib/unauthorized"
import { sessionState } from "@/state/session"
import { navigation } from "@/test/nextNavigation"
import { NotFoundBoundary } from "@/test/notFoundBoundary"
import { flush, renderWithProviders } from "@/test/render"
import { confirmSignatureDialog, fillSignatureDialog } from "@/test/signatureDialog"
import type { StoredResponsible } from "@/types/configuration"
import TeacherSyllabusDetailPage from "./TeacherSyllabusDetailPage"

type EditorProps = { id: string; value?: DocumentNode | null; disabled?: boolean; onValueChange?: (value: DocumentNode) => void }

const route = vi.hoisted(() => ({ params: { syllabus: "syllabus-1" } as Record<string, string> }))
const editors = vi.hoisted(() => ({ props: new Map<string, EditorProps>() }))

vi.mock("next/navigation", async () => ({ ...(await import("@/test/nextNavigation")), useParams: () => route.params }))
vi.mock("@/lib/unauthorized", () => ({ handleUnauthorized: vi.fn() }))
vi.mock("@/api/session", () => ({ getSession: vi.fn() }))
vi.mock("@/api/teacherAssistant", () => ({ getTeacherAssistant: vi.fn(async () => ({ available: false })), sendTeacherAssistantMessage: vi.fn() }))
vi.mock("@/components/domain/RoleDeadlineBanner", () => ({ RoleDeadlineBanner: () => <div data-testid="role-deadline-banner" /> }))
vi.mock("@/components/domain/syllabus/FreeTextEditor", () => ({
  FreeTextEditor: function FreeTextEditorStub(props: EditorProps) {
    editors.props.set(props.id, props)
    return <div id={props.id} data-free-text-editor="" />
  },
}))
vi.mock("@/components/domain/PageFrame", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/domain/PageFrame")>()
  return { ...actual, PageFrame: vi.fn(actual.PageFrame) }
})
vi.mock("@/api/support-documents", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getTeacherSupportDocuments: vi.fn(async () => ({ data: [{ id: "doc-1", title: "Guía", size: 10, uploaded_at: "2026-09-10T00:00:00Z" }] })),
}))
vi.mock("@/api/syllabi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/syllabi")>()),
  copyTeacherSyllabus: vi.fn(),
  getSyllabusVersion: vi.fn(),
  getSyllabusVersions: vi.fn(async () => ({ versions: [] })),
  restoreSyllabusVersion: vi.fn(),
  getTeacherSigningStatement: vi.fn(),
  getTeacherSyllabus: vi.fn(),
  getTeacherSyllabusPdf: vi.fn(async () => new Blob(["%PDF-"])),
  saveTeacherAnswer: vi.fn(),
  startTeacherSyllabus: vi.fn(),
  submitTeacherSyllabus: vi.fn(),
  validateTeacherSyllabus: vi.fn(),
}))

const appearance = {
  font_family: "Arial",
  body_font_size: 11,
  title_font_size: 16,
  section_font_size: 13,
  field_font_size: 11,
  text_color: "#172033",
  accent_color: "#075da9",
  table_header_background: "#dbe6f4",
  table_header_color: "#315f92",
  margin_cm: 2.5,
  orientation: "portrait",
  title_bold: true,
  title_italic: false,
  title_alignment: "center",
  section_bold: true,
  section_italic: false,
  section_alignment: "left",
  body_alignment: "left",
}

const doc = (text: string): DocumentNode => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] })
const field = (id: string, quien_llena: StoredResponsible = "docente", overrides: Partial<SyllabusField> = {}): SyllabusField => ({
  id, key: `campo_${id}`, label: "Contenido", quien_llena,
  required: true, teacher_editable: quien_llena === "docente", ...(quien_llena === "docente" ? { template: { type: "doc", content: [{ type: "paragraph" }] } } : {}), value: doc("Texto enviado"), ...overrides,
})

const syllabus = (state: "sin_iniciar" | "borrador" | "en_revision" | "correccion_solicitada" | "aprobado", quien_llena: StoredResponsible = "docente"): SyllabusDetail => ({
  id: "syllabus-1",
  subject: "Inteligencia Artificial",
  code: "SW-01",
  convocation: "2026",
  period: "2026",
  state,
  estado_visible: state === "en_revision" ? "en_coordinacion" : state === "correccion_solicitada" ? "correccion_coordinacion" : state,
  responsable: "docente",
  pendiente_de_mi: false,
  proceso_disponibilidad: "disponible",
  version_bloqueo: 2,
  iniciado_en: "2026-09-10T00:00:00Z",
  parallels: ["A"],
  teachers: ["Docente"],
  presentation: {
    appearance,
    title: "PROGRAMA DE ASIGNATURA (SÍLABO)",
    logos: { institution: "/institution.png", faculty: "/faculty.png" },
  },
  sections: [{
    id: "section-1",
    key: "descripcion",
    title: "Descripción",
    description: null,
    orientation: "portrait",
    fields: [field("field-1", quien_llena, { key: "contenido" })],
  }],
}) as unknown as SyllabusDetail

const mountPage = () => renderWithProviders(<TeacherSyllabusDetailPage />)
type Page = ReturnType<typeof mountPage>

const settle = async (): Promise<void> => {
  if (vi.isFakeTimers()) {
    for (let round = 0; round < 3; round += 1) await act(async () => { await vi.advanceTimersByTimeAsync(0) })
    return
  }
  await flush()
}

const advance = async (ms: number): Promise<void> => {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms) })
}

const editorIds = (page: Page): string[] => [...page.container.querySelectorAll("[data-free-text-editor]")].map((element) => element.id)

const typeText = async (page: Page, text: string, index = 0): Promise<void> => {
  const id = editorIds(page)[index]!
  act(() => editors.props.get(id)!.onValueChange!(doc(text)))
  await settle()
}

const emitDocument = (page: Page, value: DocumentNode, index = 0): void => {
  const id = editorIds(page)[index]!
  act(() => editors.props.get(id)!.onValueChange!(value))
}

const buttonNamed = (page: Page, name: string): HTMLButtonElement | undefined =>
  [...page.container.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent?.includes(name) || button.getAttribute("aria-label") === name)

const click = async (element: Element): Promise<void> => {
  fireEvent.click(element)
  await settle()
}

const openMoreMenu = async (page: Page): Promise<boolean> => {
  const trigger = buttonNamed(page, "Más acciones")
  if (!trigger) return false
  await act(async () => {
    fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false, pointerType: "mouse" })
  })
  return true
}

const moreMenuItems = async (page: Page): Promise<string[]> => {
  if (!(await openMoreMenu(page))) return []
  const items = [...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')].map((item) => item.textContent?.trim() ?? "")
  await act(async () => {
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" })
  })
  return items
}

const chooseMoreMenuItem = async (page: Page, name: string): Promise<void> => {
  await openMoreMenu(page)
  await click([...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((item) => item.textContent?.trim() === name)!)
}

const dialogButton = (name: string): HTMLButtonElement | undefined =>
  [...document.body.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find((button) => button.textContent?.trim() === name)

const preview = (page: Page): HTMLElement | null => page.container.querySelector('[role="region"][aria-label="Vista previa del sílabo"]')

const documentFrame = (page: Page): HTMLIFrameElement | null => preview(page)?.querySelector("iframe") ?? null

const leaveThroughLink = (): void => {
  const link = document.createElement("a")
  link.href = "/docente/mis-silabos"
  link.textContent = "Mis sílabos"
  document.body.append(link)
  fireEvent.click(link)
  link.remove()
}

const simulateExitAnimation = (): void => {
  const style = document.createElement("style")
  style.dataset.exit = ""
  style.textContent = '[data-state="closed"] { animation-name: exit; }'
  document.head.append(style)
}

const stepName = (tab: Element | null | undefined): string => tab?.querySelector("[data-step-name]")?.textContent ?? ""
const openTab = async (page: Page, title: string): Promise<void> => {
  const tab = [...page.container.querySelectorAll('[role="tab"]')].find((candidate) => candidate.textContent?.includes(title))!
  fireEvent.mouseDown(tab, { button: 0 })
  await settle()
}

describe("TeacherSyllabusDetailPage", () => {
  beforeEach(() => {
    vi.useRealTimers()
    vi.mocked(copyTeacherSyllabus).mockReset()
    vi.mocked(getTeacherSyllabus).mockReset()
    vi.mocked(getTeacherSigningStatement).mockReset()
    vi.mocked(startTeacherSyllabus).mockReset()
    vi.mocked(saveTeacherAnswer).mockReset()
    vi.mocked(submitTeacherSyllabus).mockReset()
    vi.mocked(validateTeacherSyllabus).mockReset()
    vi.mocked(handleUnauthorized).mockReset()
    vi.mocked(getTeacherSyllabusPdf).mockClear()
    URL.createObjectURL = vi.fn(() => "blob:pdf")
    URL.revokeObjectURL = vi.fn()
    vi.mocked(PageFrame).mockClear()
    editors.props.clear()
    navigation.reset("/docente/mis-silabos/syllabus-1")
    window.sessionStorage.clear()
    document.head.querySelectorAll("style[data-exit]").forEach((style) => style.remove())
  })

  it("bajo el título van el estado y, debajo, el historial", async () => {
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: { ...syllabus("en_revision"), timeline: [{ kind: "enviado", at: "2026-09-16T15:05:00Z", revision_number: 1 }] } })
    const page = mountPage()
    await flush()

    expect([...page.container.querySelectorAll("header p")].map((item) => item.textContent)).toEqual(["Estado:En coordinación", "Historial:1 movimiento"])
  })

  it("sin envíos solo va el estado bajo el título, sin el paralelo que ya sale en el sílabo", async () => {
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: syllabus("borrador") })
    const page = mountPage()
    await flush()

    expect([...page.container.querySelectorAll("header p")].map((item) => item.textContent)).toEqual(["Estado:Borrador"])
  })

  it("al actualizar la página sigue en la misma sección", async () => {
    const detail = syllabus("borrador")
    detail.sections.push({ ...structuredClone(detail.sections[0]!), id: "section-2", key: "otra", title: "Segunda", fields: [field("field-2")] })
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: detail })
    const selected = (page: Page) => stepName(page.container.querySelector('[role="tab"][aria-selected="true"]'))

    const first = mountPage()
    await settle()
    expect(selected(first)).not.toBe("Segunda")
    await openTab(first, "Segunda")
    expect(selected(first)).toBe("Segunda")
    const address = `${window.location.pathname}${window.location.search}`
    first.unmount()

    navigation.reset(address)
    const again = mountPage()
    await settle()
    expect(selected(again)).toBe("Segunda")
    again.unmount()

    navigation.reset("/docente/mis-silabos/syllabus-1?seccion=ya_no_existe")
    const unknown = mountPage()
    await settle()
    expect(selected(unknown)).toBe(detail.sections[0]!.title)
  })

  it("si el sílabo ya no es suyo (403) muestra el error de carga, sin quedarse cargando, y vuelve a «Mis sílabos»", async () => {
    vi.mocked(getTeacherSyllabus).mockRejectedValue(new ApiError("", 403))
    const page = mountPage()
    await settle()
    await settle()

    expect(page.container.textContent).not.toContain("Cargando contenido…")
    expect(page.container.querySelector('[data-slot="skeleton"]')).toBeNull()
    const alert = page.container.querySelector('[role="alert"]')!
    expect(alert.textContent).toContain("No se pudo cargar esta información")
    expect(alert.textContent).toContain("No tiene acceso a este sílabo o ya no está a su cargo")
    expect(buttonNamed(page, "Reintentar")).toBeDefined()
    expect(startTeacherSyllabus).not.toHaveBeenCalled()
    await click(buttonNamed(page, "Volver a mis sílabos")!)
    expect(navigation.push).toHaveBeenCalledWith("/docente/mis-silabos")
  })

  it("si el sílabo ya no existe muestra 404, sin mandarlo a otra pantalla", async () => {
    const silent = vi.spyOn(console, "error").mockImplementation(() => undefined)
    vi.mocked(getTeacherSyllabus).mockRejectedValue(new ApiError("No se encontró el registro.", 404))
    const page = renderWithProviders(<NotFoundBoundary><TeacherSyllabusDetailPage /></NotFoundBoundary>)
    await settle()
    await settle()

    expect(page.container.querySelector('[data-testid="not-found"]')).not.toBeNull()
    expect(navigation.replace).not.toHaveBeenCalled()
    silent.mockRestore()
  })

  it("presenta como documento de solo lectura una revisión enviada", async () => {
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: syllabus("en_revision") })
    const page = mountPage()
    await flush()

    expect(getTeacherSyllabusPdf).toHaveBeenCalledExactlyOnceWith("syllabus-1")
    expect(documentFrame(page)!.getAttribute("src")).toBe("/pdfjs/web/viewer.html")
    expect(editorIds(page)).toHaveLength(0)
  })

  it("una revisión enviada antes de que la plantilla tuviera documento se ve con la hoja de antes", async () => {
    vi.mocked(getTeacherSyllabusPdf).mockRejectedValueOnce(new ApiError("No hay documento guardado.", 404))
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: syllabus("en_revision") })
    const page = mountPage()
    await flush()

    expect(documentFrame(page)).toBeNull()
    expect(preview(page)!.textContent).toContain("PROGRAMA")
    expect(preview(page)!.closest(".max-w-396")).not.toBeNull()
    expect(preview(page)!.textContent).toContain("Texto enviado")
  })

  it("«Vista previa» muestra la hoja, queda presionado y al pulsarlo otra vez vuelve al formulario", async () => {
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: syllabus("borrador", "docente") })
    const page = mountPage()
    await flush()
    expect(preview(page)).toBeNull()
    expect(buttonNamed(page, "Vista previa")!.textContent).toBe("Vista previa")

    await click(buttonNamed(page, "Vista previa")!)
    expect(documentFrame(page)).not.toBeNull()
    expect(page.container.querySelector("#field-field-1")).toBeNull()
    expect(document.body.querySelector('[role="dialog"]')).toBeNull()
    expect(buttonNamed(page, "Enviar")).toBeUndefined()
    expect(buttonNamed(page, "Vista previa")!.getAttribute("aria-pressed")).toBe("true")
    expect(buttonNamed(page, "Más acciones")).toBeUndefined()

    await click(buttonNamed(page, "Vista previa")!)
    expect(await moreMenuItems(page)).toContain("Documentos de apoyo")
    expect(buttonNamed(page, "Vista previa")!.getAttribute("aria-pressed")).toBe("false")
    expect(preview(page)).toBeNull()
    expect(page.container.querySelector("#field-field-1")).not.toBeNull()
    page.unmount()
  })

  it("al abrir «Vista previa» gira un indicador mientras se guarda, se prepara y se abre el documento", async () => {
    let saved!: (value: { version_bloqueo: number; guardado_en: null }) => void
    let prepared!: (value: Blob) => void
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: syllabus("borrador", "docente") })
    vi.mocked(saveTeacherAnswer).mockReturnValue(new Promise((resolve) => (saved = resolve)))
    vi.mocked(getTeacherSyllabusPdf).mockReturnValueOnce(new Promise((resolve) => (prepared = resolve)))
    const page = mountPage()
    await flush()
    const spinning = () => preview(page)!.querySelector('[data-preview-loading] [role="status"]')

    emitDocument(page, doc("Texto nuevo"))
    await click(buttonNamed(page, "Vista previa")!)
    expect(spinning()).not.toBeNull()
    expect(getTeacherSyllabusPdf).not.toHaveBeenCalled()

    await act(async () => saved({ version_bloqueo: 3, guardado_en: null }))
    await settle()
    expect(getTeacherSyllabusPdf).toHaveBeenCalledOnce()
    expect(spinning()).not.toBeNull()

    await act(async () => prepared(new Blob(["%PDF-"])))
    await settle()
    expect(documentFrame(page)!.getAttribute("src")).toBe("/pdfjs/web/viewer.html")
    expect(spinning()).not.toBeNull()
  })

  it("«Vista previa» guarda lo pendiente y muestra lo último que se escribió", async () => {
    const detail = syllabus("borrador", "docente")
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: detail })
    vi.mocked(saveTeacherAnswer).mockResolvedValue({ version_bloqueo: 3, guardado_en: null })
    const page = mountPage()
    await flush()

    emitDocument(page, doc("Texto nuevo"))
    await click(buttonNamed(page, "Vista previa")!)

    expect(saveTeacherAnswer).toHaveBeenCalledWith("syllabus-1", "field-1", 2, doc("Texto nuevo"))
    expect(vi.mocked(getTeacherSyllabusPdf).mock.invocationCallOrder[0]).toBeGreaterThan(vi.mocked(saveTeacherAnswer).mock.invocationCallOrder[0]!)
    expect(documentFrame(page)).not.toBeNull()
    page.unmount()
  })

  it("el campo de texto se escribe con su editor y se guarda como documento", async () => {
    vi.useFakeTimers()
    const detail = syllabus("borrador", "docente")
    detail.sections[0]!.fields[0]!.value = null
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: detail })
    vi.mocked(saveTeacherAnswer).mockResolvedValue({ version_bloqueo: 3, guardado_en: null })
    const page = mountPage()
    await settle()

    expect(editorIds(page)).toHaveLength(1)
    const document = { type: "doc", content: [{ type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Semana 1" }] }] }] }] }
    emitDocument(page, document)
    await advance(700)
    await settle()

    expect(saveTeacherAnswer).toHaveBeenCalledWith("syllabus-1", "field-1", 2, document)
    page.unmount()
  })

  it("al recargar, cada campo respondido sigue diciendo «Guardado», y el vacío no", async () => {
    const detail = syllabus("borrador", "docente")
    detail.sections[0]!.fields.push(field("field-2", "docente", { label: "Otro", value: null }))
    detail.sections[0]!.fields[0]!.label = "Uno"
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: detail })
    const page = mountPage()
    await flush()
    const status = (id: string) => page.container.querySelector(`#field-${id}`)!.closest("[data-field-key]")?.querySelector("[data-save-status]")?.textContent

    expect(status("field-1")).toBe("Guardado")
    expect(status("field-2")).toBeUndefined()
    expect([...page.container.querySelectorAll("[data-save-status]")]).toHaveLength(1)
    const saved = page.container.querySelector<HTMLElement>("[data-save-status]")!
    expect(saved.querySelector("svg")).toHaveClass("lucide-save-check", "size-4")
    expect(saved.querySelector(".sr-only")?.textContent).toBe("Guardado")
    expect([...saved.childNodes].filter((node) => node.nodeType === Node.TEXT_NODE)).toHaveLength(0)
    fireEvent.pointerMove(saved)
    await vi.waitFor(() => expect(document.querySelector('[data-slot="tooltip-content"]')?.textContent).toContain("Guardado"))
    expect(saveTeacherAnswer).not.toHaveBeenCalled()
  })

  it("junto al campo avisa «Guardando…» mientras se guarda y «Guardado» cuando el cambio quedó guardado", async () => {
    vi.useFakeTimers()
    const detail = syllabus("borrador", "docente")
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: detail })
    let finish: (value: Awaited<ReturnType<typeof saveTeacherAnswer>>) => void = () => undefined
    vi.mocked(saveTeacherAnswer).mockImplementationOnce(() => new Promise((resolve) => { finish = resolve }))
    const page = mountPage()
    await settle()
    const status = () => page.container.querySelector('#field-field-1')?.closest("[data-field-key]")?.querySelector('[data-save-status]')?.textContent ?? null

    expect(status()).toBe("Guardado")
    emitDocument(page, doc("Texto nuevo"))
    expect(status()).toBe("Guardando…")
    await advance(700)
    await settle()
    expect(status()).toBe("Guardando…")
    await act(async () => finish({ version_bloqueo: 3, guardado_en: null }))
    await settle()
    expect(status()).toBe("Guardado")

    vi.mocked(saveTeacherAnswer).mockRejectedValueOnce(new Error("sin red"))
    emitDocument(page, doc("Otro texto"))
    await advance(700)
    await settle()
    expect(status()).toBeNull()
    page.unmount()
  })

  it("guarda tablas libres y totales escritos sin calcularlos", async () => {
    vi.useFakeTimers()
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: syllabus("borrador") })
    vi.mocked(saveTeacherAnswer).mockResolvedValue({ version_bloqueo: 3, guardado_en: null })
    const page = mountPage()
    await settle()
    const document = { type: "doc", content: [{ type: "table", content: ["Semana adicional", "999"].map((text) => ({ type: "tableRow", content: [{ type: "tableCell", content: [{ type: "paragraph", content: [{ type: "text", text }] }] }] })) }] }
    emitDocument(page, document)
    await advance(700)
    expect(saveTeacherAnswer).toHaveBeenCalledWith("syllabus-1", "field-1", 2, document)
    page.unmount()
  })

  it("los campos del docente se ven siempre abiertos, sin acordeones", async () => {
    const detail = syllabus("borrador", "docente")
    detail.sections[0]!.fields.push(field("field-2", "docente", { label: "Bibliografía" }))
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: detail })
    const page = mountPage()
    await flush()

    expect(page.container.querySelectorAll('.teacher-form [data-slot="accordion-item"], .teacher-form [data-slot="accordion-trigger"]')).toHaveLength(0)
    expect(page.container.querySelectorAll(".teacher-form [data-field-key]")).toHaveLength(2)
    expect(editorIds(page)).toEqual(["input-field-1", "input-field-2"])
    page.unmount()
  })

  it("un campo sin nombre en la plantilla se muestra sin título, sin repetir el de la sección", async () => {
    const detail = syllabus("borrador", "docente")
    detail.sections[0]!.fields = [field("field-1", "docente", { label: "" })]
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: detail })
    const page = mountPage()
    await flush()

    const item = page.container.querySelector("[data-field-key]")!
    expect(item.querySelector("h3")).toBeNull()
    expect(item.querySelector("#input-field-1")).not.toBeNull()
    page.unmount()
  })

  it("una parte que no llena el docente se lee en su sección", async () => {
    const detail = syllabus("borrador")
    detail.sections.push({
      id: "section-ethics",
      key: "conducta",
      title: "Conducta ética",
      description: null,
      orientation: "portrait",
      fields: [field("ethics-field", "institucional", { key: "conducta_etica", label: "Conducta", value: doc("Texto institucional") })],
    })
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: detail })
    const page = mountPage()
    await flush()

    const tab = [...page.container.querySelectorAll('[role="tab"]')].find((item) => stepName(item) === "Conducta ética")!
    await act(async () => {
      fireEvent.mouseDown(tab, { button: 0 })
    })
    expect(page.container.querySelector('[data-locked-field="ethics-field"]')!.textContent).toContain("Texto institucional")
    page.unmount()
  })

  it("al reenviar sin cambios desde la corrección, la confirmación lo advierte sin impedir el envío", async () => {
    vi.useFakeTimers()
    const detail = { ...syllabus("correccion_solicitada"), unchanged_since_correction: true }
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: detail })
    vi.mocked(saveTeacherAnswer).mockResolvedValue({ version_bloqueo: 3, guardado_en: null })
    const page = mountPage()
    await settle()

    await click(buttonNamed(page, "Enviar")!)
    await settle()
    expect(document.body.textContent).toContain("Sin cambios desde la solicitud de corrección")
    expect(dialogButton("Enviar")!.disabled).toBe(false)
    page.unmount()

    const edited = mountPage()
    await settle()
    await typeText(edited, "Arreglo pedido")
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: { ...detail, unchanged_since_correction: false } })
    await click(buttonNamed(edited, "Enviar")!)
    await settle()
    expect(document.body.textContent).not.toContain("Sin cambios desde la solicitud de corrección")
    edited.unmount()
  })

  it("cuántos campos faltan se dice en un tooltip del botón, sin texto a la vista", async () => {
    const detail = syllabus("borrador")
    detail.sections[0]!.fields[0]!.value = null
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: detail })
    const page = mountPage()
    await flush()

    const submit = buttonNamed(page, "Enviar")!
    expect(submit.disabled).toBe(false)
    const hint = page.container.querySelector("#submit-hint")!
    expect(hint.textContent).toBe("Falta 1 campo por completar")
    expect(hint.classList.contains("sr-only")).toBe(true)
    const trigger = submit.parentElement!
    expect(trigger.tabIndex).toBe(0)
    expect(trigger.getAttribute("aria-describedby")).toBe("submit-hint")
    fireEvent.focus(trigger)
    await flush()
    expect(document.querySelector('[role="tooltip"]')!.textContent).toBe("Falta 1 campo por completar")
    page.unmount()
  })

  it("un campo con texto y una pregunta sin contestar cuenta como falta, igual que al enviar", async () => {
    const levels = [{ const: "alta", title: "Alta" }, { const: "baja", title: "Baja" }]
    const detail = syllabus("borrador")
    detail.sections[0]!.fields[0]!.value = {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "Nivel de aporte" }, { type: "response", attrs: { kind: "una", options: levels, value: null, id: "nivel" } }] }],
    } as never
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: detail })
    const page = mountPage()
    await flush()

    expect(page.container.querySelector("#submit-hint")?.textContent).toBe("Falta 1 campo por completar")
    page.unmount()
  })

  it("una pregunta oculta por su condición no cuenta como falta y «Enviar» sigue su camino", async () => {
    const yesNo = [{ const: "Sí", title: "Sí" }, { const: "No", title: "No" }]
    const asked = (value: string | null) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "una", options: yesNo, value, id: "tiene" } }] }] })
    const detail = syllabus("borrador")
    const [base] = detail.sections[0]!.fields
    detail.sections[0]!.fields = [
      { ...base!, id: "pregunta", key: "pregunta", label: "¿Tiene?", template: asked(null), value: asked("No") },
      { ...base!, id: "detalle", key: "detalle", label: "Detalle", value: null, show_if: { response: "tiene", options: ["Sí"] } },
    ] as never
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: detail })
    const page = mountPage()
    await flush()

    expect(page.container.querySelector("#submit-hint")).toBeNull()
    await click(buttonNamed(page, "Enviar")!)
    expect(dialogButton("Enviar")).toBeTruthy()
    page.unmount()
  })

  it("muestra el comentario general de coordinación, sin observaciones por campo", async () => {
    const draft = syllabus("correccion_solicitada")
    draft.review_comments = [{
      stage: "coordinacion",
      comment: "Aclare el resultado",
      commented_at: "2026-09-29T09:00:00-05:00",
      commented_by: "Coordinación Demo",
      revision_number: 1,
    }]
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: draft })
    const page = mountPage()
    await flush()

    expect(page.container.querySelector(".review-comment")!.textContent).toContain("Coordinación solicitó correcciones")
    expect(page.container.querySelector(".review-comment")!.textContent).toContain("Aclare el resultado")
    expect(page.container.querySelector('button[aria-label="Comentarios"]')).toBeNull()
    expect(page.container.textContent).not.toContain("Está preparando una nueva revisión")
    expect(page.container.textContent).not.toContain("Guardar respuesta")
    page.unmount()
  })

  it("los libros que señala Biblioteca salen igual que los comentarios de Coordinación: en su campo y con el número en la pestaña", async () => {
    const detail = syllabus("correccion_solicitada")
    detail.sections.push({
      id: "section-2",
      key: "bibliografia",
      title: "Bibliografía",
      description: null,
      orientation: "portrait",
      fields: [field("field-2", "docente", { key: "bibliografia_basica", label: "Básica" })],
    } as never)
    detail.review_comments = [{
      stage: "biblioteca",
      comment: "Básica › Libro 1: El libro no está disponible en biblioteca",
      commented_at: "2026-09-29T09:00:00-05:00",
      commented_by: "Biblioteca Demo",
      revision_number: 1,
      field_comments: [{ section_key: "bibliografia", field_key: "bibliografia_basica", label: "Básica", part: "Libro 1", quote: null, text: "El libro no está disponible en biblioteca", changed: false }],
    }]
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: detail })
    const page = mountPage()
    await flush()

    const notice = page.container.querySelector(".review-comment")!
    expect(notice.textContent).toContain("Biblioteca solicitó correcciones")
    expect(notice.querySelectorAll("li")).toHaveLength(0)
    const tab = [...page.container.querySelectorAll('[role="tab"]')].find((candidate) => candidate.textContent?.includes("Bibliografía"))!
    expect(tab.querySelector("[data-comment-count]")!.textContent).toContain("1")
    await openTab(page, "Bibliografía")
    const card = page.container.querySelector('[data-field-key="bibliografia_basica"] [data-review-comment]')!
    expect(card.textContent).toContain("Libro 1")
    expect(card.textContent).not.toContain("Básica")
    page.unmount()
  })

  it("muestra cada comentario de coordinación junto a su campo, con su cita y el número en la pestaña, sin «Listo»", async () => {
    const detail = syllabus("correccion_solicitada")
    detail.sections.push({
      id: "section-2",
      key: "bibliografia",
      title: "Bibliografía",
      description: null,
      orientation: "portrait",
      fields: [field("field-2", "docente", { key: "bibliografia_basica", label: "Bibliografía básica" })],
    } as never)
    const first = { section_key: "descripcion", field_key: "contenido", label: "Contenido", part: "Punto 2", quote: "Texto", text: "Use un verbo medible", changed: false }
    const second = { section_key: "bibliografia", field_key: "bibliografia_basica", label: "Bibliografía básica", part: null, quote: null, text: "Agregue un libro reciente", changed: true }
    detail.review_comments = [{
      stage: "coordinacion",
      comment: "Contenido › Punto 2: Use un verbo medible\nBibliografía básica: Agregue un libro reciente",
      commented_at: "2026-09-29T09:00:00-05:00",
      commented_by: "Coordinación Demo",
      revision_number: 1,
      field_comments: [first, second],
    }]
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: detail })
    const page = mountPage()
    await flush()

    const notice = page.container.querySelector(".review-comment")!
    expect(notice.textContent).toContain("Coordinación solicitó correcciones")
    expect(notice.textContent).toContain("Ir a la primera")
    expect(notice.textContent).not.toContain("Use un verbo medible")
    expect(notice.textContent).not.toContain("\n")
    const card = page.container.querySelector('[data-field-key="contenido"] [data-review-comment]')!
    expect(card.textContent).toContain("Use un verbo medible")
    expect(card.querySelector("mark")!.textContent).toBe("Texto")
    expect(card.textContent).not.toContain("Cambiado")
    const tab = (title: string) => [...page.container.querySelectorAll('[role="tab"]')].find((candidate) => candidate.textContent?.includes(title))!
    expect(tab("Descripción").querySelector("[data-comment-count]")!.textContent).toContain("1")
    expect(tab("Bibliografía").querySelector("[data-comment-count]")!.textContent).toContain("1")

    expect(card.textContent).not.toContain("Listo")

    await openTab(page, "Bibliografía")
    expect(page.container.querySelector('[data-field-key="bibliografia_basica"] [data-review-comment]')!.textContent).not.toContain("Cambiado")
    page.unmount()
  })

  it("al editar el campo comentado no marca «Cambiado»: el comentario se queda igual", async () => {
    const detail = syllabus("correccion_solicitada")
    detail.review_comments = [{
      stage: "coordinacion",
      comment: "Revise el contenido completo",
      commented_at: "2026-09-29T09:00:00-05:00",
      commented_by: "Coordinación Demo",
      revision_number: 1,
      field_comments: [{ section_key: "descripcion", field_key: "contenido", label: "Contenido", part: null, quote: null, text: "Amplíe la descripción" }],
    }]
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: detail })
    vi.mocked(saveTeacherAnswer).mockResolvedValue({ version_bloqueo: 3, guardado_en: "2026-09-30T10:00:00Z", state: "correccion_solicitada" } as never)
    const page = mountPage()
    await flush()
    await typeText(page, "Descripción ampliada")
    const card = page.container.querySelector('[data-field-key="contenido"] [data-review-comment]')!
    expect(card.textContent).toContain("Amplíe la descripción")
    expect(card.textContent).not.toContain("Cambiado")
    page.unmount()
  })

  it("detiene el autoguardado y ofrece recarga ante un conflicto de versión", async () => {
    vi.useFakeTimers()
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: syllabus("borrador") })
    vi.mocked(saveTeacherAnswer).mockRejectedValue(new ApiError("El borrador cambió", 409))
    const page = mountPage()
    await settle()

    await typeText(page, "Cambio local")
    await advance(700)
    await settle()

    expect(page.container.querySelector(".feedback.error")!.textContent).toContain("otra sesión")
    expect(page.container.querySelector(".feedback.error button")!.textContent).toBe("Recargar borrador")
    page.unmount()
  })

  it("conserva lo que se escribe cuando el borrador cambió en otro campo y lo guarda con la versión nueva", async () => {
    vi.useFakeTimers()
    const changed = syllabus("borrador")
    changed.version_bloqueo = 5
    vi.mocked(getTeacherSyllabus).mockResolvedValueOnce({ syllabus: syllabus("borrador") }).mockResolvedValue({ syllabus: changed })
    vi.mocked(saveTeacherAnswer)
      .mockRejectedValueOnce(new ApiError("El borrador cambió", 409))
      .mockResolvedValue({ version_bloqueo: 6, guardado_en: null })
    const page = mountPage()
    await settle()

    await typeText(page, "Cambio local")
    await advance(700)
    await settle()
    await advance(700)
    await settle()

    expect(page.container.querySelector(".feedback.error")).toBeNull()
    expect(vi.mocked(saveTeacherAnswer).mock.lastCall).toEqual(["syllabus-1", "field-1", 5, doc("Cambio local")])
    expect(editors.props.get(editorIds(page)[0]!)!.value).toEqual(doc("Cambio local"))
    page.unmount()
  })

  it("ofrece recarga sin sobrescribir cuando el cambio tocó el mismo campo que se estaba escribiendo", async () => {
    vi.useFakeTimers()
    const before = syllabus("borrador")
    const changed = syllabus("borrador")
    changed.version_bloqueo = 5
    changed.sections[0]!.fields[0]!.value = doc("Texto que cambió otra persona")
    vi.mocked(getTeacherSyllabus).mockResolvedValueOnce({ syllabus: before }).mockResolvedValue({ syllabus: changed })
    vi.mocked(saveTeacherAnswer).mockRejectedValue(new ApiError("El borrador cambió", 409))
    const page = mountPage()
    await settle()

    await typeText(page, "Cambio local")
    await advance(700)
    await settle()
    await advance(700)
    await settle()

    expect(page.container.querySelector(".feedback.error button")!.textContent).toBe("Recargar borrador")
    expect(vi.mocked(saveTeacherAnswer)).toHaveBeenCalledTimes(1)
    expect(editors.props.get(editorIds(page)[0]!)!.value).toEqual(doc("Cambio local"))
    page.unmount()
  })

  it("detiene el envío si el sílabo cambió mientras se enviaba, guarda lo escrito y deja volver a enviar", async () => {
    vi.useFakeTimers()
    const changed = syllabus("borrador")
    changed.version_bloqueo = 5
    vi.mocked(getTeacherSyllabus).mockResolvedValueOnce({ syllabus: syllabus("borrador") }).mockResolvedValue({ syllabus: changed })
    let failFirst: () => void = () => undefined
    let finishRetry: () => void = () => undefined
    vi.mocked(saveTeacherAnswer)
      .mockImplementationOnce(() => new Promise((_resolve, reject) => { failFirst = () => reject(new ApiError("El borrador cambió", 409)) }))
      .mockImplementationOnce(() => new Promise((resolve) => { finishRetry = () => resolve({ version_bloqueo: 6, guardado_en: null }) }))
    vi.mocked(submitTeacherSyllabus).mockResolvedValue({ message: "Sílabo enviado.", syllabus: syllabus("en_revision") })
    const page = mountPage()
    await settle()

    await typeText(page, "Último cambio")
    await advance(700)
    await click(buttonNamed(page, "Enviar")!)
    await click(dialogButton("Enviar")!)
    await act(async () => { failFirst() })
    await settle()

    expect(vi.mocked(saveTeacherAnswer)).toHaveBeenCalledTimes(2)
    expect(submitTeacherSyllabus).not.toHaveBeenCalled()

    await act(async () => { finishRetry() })
    await settle()

    expect(submitTeacherSyllabus).not.toHaveBeenCalled()
    expect(page.container.querySelector(".feedback.error")!.textContent).toContain("El sílabo cambió. Revíselo y vuelva a enviarlo")
    expect(page.container.querySelector(".feedback.error button")).toBeNull()

    await click(buttonNamed(page, "Enviar")!)
    await click(dialogButton("Enviar")!)

    expect(vi.mocked(submitTeacherSyllabus).mock.lastCall?.[1]).toBe(6)
    page.unmount()
  })

  it("tampoco envía si el cambio llega con la confirmación del envío abierta", async () => {
    vi.useFakeTimers()
    const changed = syllabus("borrador")
    changed.version_bloqueo = 5
    vi.mocked(getTeacherSyllabus).mockResolvedValueOnce({ syllabus: syllabus("borrador") }).mockResolvedValue({ syllabus: changed })
    vi.mocked(saveTeacherAnswer)
      .mockRejectedValueOnce(new ApiError("El borrador cambió", 409))
      .mockResolvedValue({ version_bloqueo: 6, guardado_en: null })
    const page = mountPage()
    await settle()

    await typeText(page, "Último cambio")
    await click(buttonNamed(page, "Enviar")!)
    await advance(700)
    await settle()
    await click(dialogButton("Enviar")!)

    expect(submitTeacherSyllabus).not.toHaveBeenCalled()
    expect(page.container.querySelector(".feedback.error")!.textContent).toContain("El sílabo cambió. Revíselo y vuelva a enviarlo")
    page.unmount()
  })

  it("también recupera lo escrito mientras un guardado anterior del mismo campo seguía en curso", async () => {
    vi.useFakeTimers()
    const before = syllabus("borrador")
    const afterOtherChange = syllabus("borrador")
    afterOtherChange.version_bloqueo = 4
    afterOtherChange.sections[0]!.fields[0]!.document = doc("uno")
    afterOtherChange.sections[0]!.fields[0]!.value = doc("uno")
    vi.mocked(getTeacherSyllabus).mockResolvedValueOnce({ syllabus: before }).mockResolvedValue({ syllabus: afterOtherChange })
    let finishFirst: () => void = () => undefined
    vi.mocked(saveTeacherAnswer)
      .mockImplementationOnce(() => new Promise((resolve) => { finishFirst = () => resolve({ version_bloqueo: 3, guardado_en: null }) }))
      .mockRejectedValueOnce(new ApiError("El borrador cambió", 409))
      .mockResolvedValue({ version_bloqueo: 5, guardado_en: null })
    const page = mountPage()
    await settle()

    await typeText(page, "uno")
    await advance(700)
    await typeText(page, "uno dos")
    await act(async () => { finishFirst() })
    await settle()
    await advance(700)
    await settle()

    expect(page.container.querySelector(".feedback.error")).toBeNull()
    expect(vi.mocked(saveTeacherAnswer).mock.lastCall).toEqual(["syllabus-1", "field-1", 4, doc("uno dos")])
    page.unmount()
  })

  it("avisa que no envió aunque se siga escribiendo mientras se guarda el reintento", async () => {
    vi.useFakeTimers()
    const changed = syllabus("borrador")
    changed.version_bloqueo = 5
    vi.mocked(getTeacherSyllabus).mockResolvedValueOnce({ syllabus: syllabus("borrador") }).mockResolvedValue({ syllabus: changed })
    let finishRetry: () => void = () => undefined
    vi.mocked(saveTeacherAnswer)
      .mockRejectedValueOnce(new ApiError("El borrador cambió", 409))
      .mockImplementationOnce(() => new Promise((resolve) => { finishRetry = () => resolve({ version_bloqueo: 6, guardado_en: null }) }))
      .mockResolvedValue({ version_bloqueo: 7, guardado_en: null })
    const page = mountPage()
    await settle()

    await typeText(page, "uno")
    await click(buttonNamed(page, "Enviar")!)
    await click(dialogButton("Enviar")!)
    await typeText(page, "uno dos")
    await act(async () => { finishRetry() })
    await settle()

    expect(submitTeacherSyllabus).not.toHaveBeenCalled()
    expect(page.container.querySelector(".feedback.error")?.textContent).toContain("El sílabo cambió. Revíselo y vuelva a enviarlo")
    page.unmount()
  })

  it("deja «Anterior» y «Siguiente» separados de la tarjeta, con la misma separación entre las partes del formulario", async () => {
    const draft = syllabus("borrador")
    draft.sections.push({ ...structuredClone(draft.sections[0]!), id: "section-2", title: "Segunda", fields: [field("field-2")] })
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: draft })
    const page = mountPage()
    await flush()

    const navigationBar = page.container.querySelector('nav[aria-label="Secciones anterior y siguiente"]')!
    expect(navigationBar.parentElement).toHaveClass("flex", "flex-col", "gap-8")
    page.unmount()
  })

  it("«Enviar» sale al final del formulario y solo en la última sección, no arriba", async () => {
    const draft = syllabus("borrador")
    draft.sections.push({ ...structuredClone(draft.sections[0]!), id: "section-2", title: "Segunda", fields: [field("field-2")] })
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: draft })
    const page = mountPage()
    await flush()

    const navigationBar = () => page.container.querySelector('nav[aria-label="Secciones anterior y siguiente"]')!
    expect(buttonNamed(page, "Enviar")).toBeUndefined()
    expect(navigationBar().textContent).toContain("Siguiente")

    await click(buttonNamed(page, "Siguiente")!)
    const submit = buttonNamed(page, "Enviar")!
    expect(navigationBar().contains(submit)).toBe(true)
    expect(navigationBar().textContent).not.toContain("Siguiente")
    expect(page.container.querySelector("header")?.contains(submit) ?? false).toBe(false)
    page.unmount()
  })

  const dateField = (): SyllabusField => {
    const asked: DocumentNode = { type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "fecha", options: [], value: "" } }] }] }
    return field("fecha_entrega", "docente", { key: "fecha_entrega", label: "Fecha de entrega", template: asked, value: null })
  }

  it("deja las firmas fuera del formulario, oculta el botón de validación y muestra los errores vigentes", async () => {
    const draft = syllabus("borrador")
    draft.sections.push({
      id: "section-review",
      key: "revision",
      title: "Revisión y aprobación",
      description: "Complete los campos aplicables",
      orientation: "portrait",
      fields: [field("review-field", "institucional", { key: "firmas", label: "Firmas", value: { type: "doc", content: [{ type: "paragraph", content: [{ type: "variable", attrs: { id: "firma_coordinador" } }] }] } }), dateField()],
    })
    draft.validation = {
      version_bloqueo: draft.version_bloqueo,
      blocking_errors: 1,
      warnings: 0,
      results: [{
        field_id: "field-1",
        code: "campo_obligatorio_faltante",
        severity: "error",
        message: "«Descripción de la asignatura» está vacío. Complételo antes de enviar",
      }],
    }
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: draft })
    const page = mountPage()
    await flush()

    expect(page.container.textContent).toContain("Descripción")
    expect(page.container.textContent).not.toContain("Resultados de validación")
    expect(page.container.textContent).toContain("está vacío")
    expect([...page.container.querySelectorAll("button")].some((button) => button.textContent === "Validar sílabo")).toBe(false)
    await openTab(page, "Revisión y aprobación")
    expect(page.container.querySelector('[data-field-key="firmas"]')).toBeNull()
    expect(page.container.querySelector('[data-field-key="fecha_entrega"]')).not.toBeNull()
    page.unmount()
  })

  it("la fecha de entrega es una pregunta más: se elige en el calendario y se guarda como respuesta", async () => {
    const draft = syllabus("borrador")
    draft.sections.push({
      id: "section-review",
      key: "revision",
      title: "Revisión y aprobación",
      description: "",
      orientation: "portrait",
      fields: [dateField()],
    })
    draft.validation = {
      version_bloqueo: draft.version_bloqueo,
      blocking_errors: 1,
      warnings: 0,
      results: [{ field_id: "fecha_entrega", code: "campo_obligatorio_faltante", severity: "error", message: "«Fecha de entrega» está vacío. Complételo antes de enviar." }],
    }
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: draft })
    vi.mocked(saveTeacherAnswer).mockResolvedValue({ estado: "borrador", version_bloqueo: 3, guardado_en: null })
    const page = mountPage()
    await flush()
    await openTab(page, "Revisión y aprobación")
    const box = page.container.querySelector('[data-field-key="fecha_entrega"]')!
    expect(box.textContent).toContain("«Fecha de entrega» está vacío. Complételo antes de enviar.")

    fireEvent.click(box.querySelector("[data-response-date] button")!)
    await flush()
    fireEvent.click([...document.querySelectorAll<HTMLButtonElement>('[role="grid"] button')].find((button) => !button.disabled)!)
    await settle()
    await waitFor(() => expect(saveTeacherAnswer).toHaveBeenCalled(), { timeout: 2000 })
    await flush()

    expect(saveTeacherAnswer).toHaveBeenCalledWith("syllabus-1", "fecha_entrega", 2, expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/))
    const saved = page.container.querySelector('[data-field-key="fecha_entrega"]')!
    expect(saved.textContent).toContain("Guardado")
    expect(saved.textContent).not.toContain("antes de enviar")
    page.unmount()
  })

  it("mantiene Enviar habilitado mientras falta un campo", async () => {
    const draft = syllabus("borrador")
    draft.sections[0]!.fields[0]!.value = null
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: draft })
    const page = mountPage()
    await flush()

    const send = buttonNamed(page, "Enviar")
    expect(send).toBeDefined()
    expect(send!.disabled).toBe(false)
    expect(page.container.querySelector(".submit-hint")).toBeNull()

    await typeText(page, "Contenido")
    expect(buttonNamed(page, "Enviar")!.disabled).toBe(false)
    expect(page.container.querySelector(".submit-hint")).toBeNull()
    page.unmount()
  })

  it("también ofrece copiar desde otro paralelo con la corrección pedida", async () => {
    const corrected = syllabus("correccion_solicitada")
    corrected.copy_sources = [{ id: "syllabus-2", parallel: "B", state: "borrador" }]
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: corrected })
    const page = mountPage()
    await flush()
    expect(await moreMenuItems(page)).toContain("Copiar desde paralelo B")
    page.unmount()
  })

  it("copia el contenido desde otro paralelo del docente tras confirmar", async () => {
    const draft = syllabus("borrador")
    draft.copy_sources = [{ id: "syllabus-2", parallel: "B", state: "borrador" }]
    const copied = syllabus("borrador")
    copied.version_bloqueo = 3
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: draft })
    vi.mocked(copyTeacherSyllabus).mockResolvedValue({ message: "Contenido copiado", syllabus: copied })
    const page = mountPage()
    await flush()

    await chooseMoreMenuItem(page, "Copiar desde paralelo B")
    expect(document.body.textContent).toContain("¿Copiar desde el paralelo B?")
    await click([...document.body.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find((button) => button.textContent?.includes("Copiar contenido"))!)

    expect(copyTeacherSyllabus).toHaveBeenCalledWith("syllabus-1", "syllabus-2", 2)
    expect(await moreMenuItems(page)).not.toContain("Copiar desde paralelo B")
    page.unmount()
  })

  const withVersion = (): void => {
    const item = { id: "v1", saved_at: "2026-12-20T14:00:00Z", reason: "avance" as const, subject: "Inteligencia Artificial", parallel: "A", period: "2026" }
    vi.mocked(getSyllabusVersions).mockResolvedValue({ versions: [item] })
    vi.mocked(getSyllabusVersion).mockResolvedValue({ version: { ...item, sections: [{ title: "Descripción", answers: [{ key: "field-1", label: "Contenido", document: doc("De antes"), question: "field-1", same: false }] }] } })
  }
  const openVersion = async (page: Page): Promise<void> => {
    await chooseMoreMenuItem(page, "Versiones anteriores")
    await click(document.body.querySelector('[role="dialog"] li button')!)
  }

  it("recupera una versión anterior: guarda antes lo pendiente y muestra lo que devuelve el servidor", async () => {
    const recovered = syllabus("borrador")
    recovered.version_bloqueo = 4
    recovered.sections[0]!.fields[0]!.value = doc("De antes")
    withVersion()
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: syllabus("borrador") })
    vi.mocked(saveTeacherAnswer).mockResolvedValue({ version_bloqueo: 3, guardado_en: null })
    vi.mocked(restoreSyllabusVersion).mockResolvedValue({ message: "Respuesta recuperada.", syllabus: recovered })
    const saved = vi.spyOn(toast, "success").mockImplementation(() => "")
    const page = mountPage()
    await flush()
    await typeText(page, "A medio escribir")

    await openVersion(page)
    expect(document.body.querySelector('[role="dialog"]')!.textContent).toContain("De antes")
    await click(dialogButton("Recuperar")!)

    expect(saveTeacherAnswer).toHaveBeenCalledWith("syllabus-1", "field-1", 2, doc("A medio escribir"))
    expect(restoreSyllabusVersion).toHaveBeenCalledWith("syllabus-1", "v1", 3, "field-1")
    expect(editors.props.get(editorIds(page)[0]!)!.value).toEqual(doc("De antes"))
    expect(saved).toHaveBeenCalledWith("Respuesta recuperada")
    page.unmount()
  })

  it("si el sílabo cambió en otra ventana no recupera nada y ofrece recargar", async () => {
    withVersion()
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: syllabus("borrador") })
    vi.mocked(restoreSyllabusVersion).mockRejectedValue(new ApiError("El borrador cambió en otra sesión.", 409))
    const page = mountPage()
    await flush()

    await openVersion(page)
    await click(dialogButton("Recuperar todo")!)
    await flush()

    expect(restoreSyllabusVersion).toHaveBeenCalledWith("syllabus-1", "v1", 2, null)
    expect(page.container.textContent).toContain("El borrador cambió en otra sesión")
    expect(buttonNamed(page, "Recargar borrador")).toBeTruthy()
    page.unmount()
  })

  it("con el proceso en pausa las versiones anteriores solo se consultan", async () => {
    withVersion()
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: { ...syllabus("borrador"), editable: false, edit_block_reason: "El proceso de sílabos está en pausa.", edit_blocked_by_convocation: true } })
    const page = mountPage()
    await flush()

    await openVersion(page)
    expect(document.body.querySelector('[role="dialog"]')!.textContent).toContain("De antes")
    expect(dialogButton("Recuperar")).toBeUndefined()
    expect(dialogButton("Recuperar todo")).toBeUndefined()
    page.unmount()
  })

  it("permite enviar sin validar antes y marca los errores bloqueantes que devuelve el servidor", async () => {
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: syllabus("borrador") })
    vi.mocked(submitTeacherSyllabus).mockRejectedValue(new ApiError("Corrija los errores", 422, { validation: ["Corrija los errores determinísticos antes de enviar"] }))
    vi.mocked(validateTeacherSyllabus).mockResolvedValue({
      message: "Validación completada",
      validation: {
        version_bloqueo: 2,
        blocking_errors: 2,
        warnings: 0,
        results: [
          { field_id: "field-1", code: "campo_obligatorio_faltante", severity: "error", message: "Completa «Contenido»" },
          { field_id: "master-1", code: "dato_maestro_faltante", severity: "error", message: "Falta el dato institucional de créditos" },
        ],
      },
    })
    window.HTMLElement.prototype.scrollIntoView = vi.fn()
    const page = mountPage()
    await flush()

    const send = buttonNamed(page, "Enviar")
    expect(send).toBeDefined()
    await click(send!)

    expect(submitTeacherSyllabus).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain("¿Enviar a revisión?")
    const confirm = dialogButton("Enviar")
    expect(confirm).toBeDefined()
    await click(confirm!)

    expect(submitTeacherSyllabus).toHaveBeenCalledWith("syllabus-1", 2, expect.any(String), null, null)
    expect(getTeacherSigningStatement).not.toHaveBeenCalled()
    expect(page.container.querySelector(".submit-feedback")).toBeNull()
    expect(buttonNamed(page, "Ir a la primera")).toBeUndefined()
    expect(page.container.querySelector(".feedback.error")!.textContent).toContain("Falta el dato institucional de créditos")
    expect(page.container.querySelector(".feedback.error")!.textContent).not.toContain("Completa «Contenido»")
    expect(page.container.textContent).not.toContain("Pulse cada una")
    expect(page.container.querySelector("#field-field-1")!.getAttribute("data-invalid")).toBe("true")

    await typeText(page, "Contenido nuevo")
    expect(page.container.querySelector("#field-field-1")!.getAttribute("data-invalid")).toBe("false")
    page.unmount()
  })

  const questionField = (attrs: Record<string, unknown>, value: unknown = null) => {
    const template = { type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { options: [], ...attrs, value } }] }] } as unknown as DocumentNode
    return field("field-1", "docente", { key: "contenido", required: false, template, value: template })
  }
  const TABLE = { type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "numero", options: [], id: "horas", value: null } }] }] }] }] }

  it("si las horas no cuadran al enviar, la vista y el foco van al mensaje, no a una celda correcta", async () => {
    const seen: Element[] = []
    window.HTMLElement.prototype.scrollIntoView = vi.fn(function (this: Element) { seen.push(this) })
    const detail = syllabus("borrador")
    detail.sections[0]!.fields = [questionField({ kind: "tabla", table: TABLE }, { horas: 3 })]
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: detail })
    vi.mocked(submitTeacherSyllabus).mockRejectedValue(new ApiError("Corrija", 422, { validation: ["Corrija"] }))
    vi.mocked(validateTeacherSyllabus).mockResolvedValue({
      message: "", validation: { version_bloqueo: 2, blocking_errors: 1, warnings: 0, results: [{ field_id: "field-1", code: "horas_no_coinciden", severity: "error", message: "«Contenido»: no se cumple lo pedido en los totales" }] },
    })
    const page = mountPage()
    await flush()
    await click(buttonNamed(page, "Enviar")!)
    await click(dialogButton("Enviar")!)

    const message = page.container.querySelector("#field-field-1 > [data-slot='field-error']")!
    expect(message.textContent).toContain("no se cumple lo pedido en los totales")
    expect(seen.at(-1)).toBe(message)
    expect(message).toHaveFocus()
    page.unmount()
  })

  it("una respuesta fuera de regla no se manda al servidor ni saca avisos arriba; «Enviar» lleva a ella", async () => {
    vi.useFakeTimers()
    window.HTMLElement.prototype.scrollIntoView = vi.fn()
    const detail = syllabus("borrador")
    detail.sections[0]!.fields = [questionField({ kind: "numero", maxValue: 5 }, 3)]
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: detail })
    vi.mocked(saveTeacherAnswer).mockResolvedValue({ version_bloqueo: 3, guardado_en: null } as never)
    const page = mountPage()
    await settle()
    const input = page.container.querySelector<HTMLInputElement>("#field-field-1 input")!
    fireEvent.change(input, { target: { value: "9" } })
    await advance(700)
    await settle()
    expect(saveTeacherAnswer).not.toHaveBeenCalled()
    expect(page.container.querySelector(".feedback.error")).toBeNull()
    expect(page.container.querySelector("[data-save-status]")).toBeNull()

    await click(buttonNamed(page, "Enviar")!)
    expect(document.body.textContent).not.toContain("¿Enviar a revisión?")
    expect(page.container.textContent).toContain("Escriba un número entero hasta 5")
    expect(input).toHaveFocus()

    fireEvent.change(input, { target: { value: "4" } })
    await advance(700)
    await settle()
    expect(saveTeacherAnswer).toHaveBeenCalledWith("syllabus-1", "field-1", 2, 4)
    page.unmount()
  })

  it("con el asistente apagado el docente no ve nada del asistente", async () => {
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: syllabus("borrador") })
    const page = mountPage()
    await flush()

    expect(buttonNamed(page, "Asistente")).toBeUndefined()
    expect(page.container.querySelector('aside[aria-label="Asistente de unidades"]')).toBeNull()
    page.unmount()
  })

  it("al abrir un sílabo sin iniciar, lo prepara solo y muestra el formulario sin pasarlo a borrador", async () => {
    const pending = { ...syllabus("borrador"), state: "sin_iniciar" as SyllabusDetail["state"], estado_visible: "sin_iniciar" as SyllabusDetail["estado_visible"], iniciado_en: null }
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: pending })
    vi.mocked(startTeacherSyllabus).mockResolvedValue({ message: "Sílabo preparado", syllabus: { ...syllabus("borrador"), state: "sin_iniciar", estado_visible: "sin_iniciar" } })
    const page = mountPage()
    await flush()

    expect(startTeacherSyllabus).toHaveBeenCalledTimes(1)
    expect(startTeacherSyllabus).toHaveBeenCalledWith(pending.id)
    expect(page.container.querySelector('[data-tour="page-header"]')!.textContent).toContain("Sin iniciar")
    expect(page.container.querySelector('[data-tour="page-header"]')!.textContent).not.toContain("Borrador")
    expect(page.container.querySelector('[data-tour="page-header"]')!.textContent).toContain("Volver a mis sílabos")
    expect(buttonNamed(page, "Iniciar borrador")).toBeUndefined()
    expect(page.container.textContent).not.toContain("Listo para iniciar")
    expect(editorIds(page)).toHaveLength(1)
    page.unmount()
  })

  it("un sílabo ya preparado sin iniciar se edita sin volver a prepararlo y pasa a «Borrador» con el primer cambio guardado", async () => {
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: { ...syllabus("borrador", "docente"), state: "sin_iniciar", estado_visible: "sin_iniciar" } })
    vi.mocked(saveTeacherAnswer).mockResolvedValue({ estado: "borrador", version_bloqueo: 3, guardado_en: null })
    const page = mountPage()
    await flush()

    expect(startTeacherSyllabus).not.toHaveBeenCalled()
    expect(editorIds(page)).toHaveLength(1)
    const header = () => page.container.querySelector('[data-tour="page-header"]')!.textContent
    expect(header()).toContain("Sin iniciar")
    emitDocument(page, doc("Texto nuevo"))
    await click(buttonNamed(page, "Vista previa")!)

    expect(saveTeacherAnswer).toHaveBeenCalledWith("syllabus-1", "field-1", 2, doc("Texto nuevo"))
    expect(header()).toContain("Borrador")
    expect(header()).not.toContain("Sin iniciar")
    page.unmount()
  })

  it("ofrece «Documentos de apoyo» solo mientras el docente llena el sílabo", async () => {
    for (const [state, offered] of [["sin_iniciar", true], ["borrador", true], ["correccion_solicitada", true], ["en_revision", false], ["aprobado", false]] as const) {
      vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: syllabus(state) })
      const page = mountPage()
      await flush()

      expect((await moreMenuItems(page)).includes("Documentos de apoyo"), state).toBe(offered)
      page.unmount()
    }
  })

  it("marca con aria-selected la pestaña de la sección abierta aunque el mensaje emergente cambie data-state", async () => {
    const detail = syllabus("borrador")
    detail.sections.push({ ...detail.sections[0]!, id: "section-2", key: "otra", title: "Otra", fields: [field("field-2")] })
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: detail })
    const page = mountPage()
    await flush()

    const [first, second] = [...page.container.querySelectorAll('[role="tab"]')]
    expect(first!.querySelector("[data-step-number]")).toHaveClass("bg-primary", "text-primary-foreground")
    expect(second!.querySelector("[data-step-number]")).not.toHaveClass("bg-primary")
    expect(first!.getAttribute("aria-selected")).toBe("true")
    expect(second!.getAttribute("aria-selected")).toBe("false")
    page.unmount()
  })

  it("usa el encabezado normal de la app: sin barra propia, sin repetir la franja de plazo y con Volver sobre el título", async () => {
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: syllabus("borrador") })
    const page = mountPage()
    await flush()

    expect(page.container.querySelector('header[aria-label="Herramientas del sílabo"]')).toBeNull()
    expect(page.container.querySelector('[data-testid="role-deadline-banner"]')).toBeNull()
    expect(page.container.querySelector('[data-tour="page-header"]')!.textContent).toContain("Volver a mis sílabos")
    page.unmount()
  })

  it("en pausa no ofrece iniciar ni repite el motivo: lo explica la franja", async () => {
    for (const state of ["sin_iniciar", "borrador"] as const) {
      const draft = syllabus("borrador")
      draft.state = state as SyllabusDetail["state"]
      draft.editable = false
      draft.edit_block_reason = "El proceso de sílabos está en pausa. Podrá continuar la edición cuando se reanude"
      draft.edit_blocked_by_convocation = true
      vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: draft })
      const page = mountPage()
      await flush()

      expect(buttonNamed(page, "Iniciar borrador")).toBeUndefined()
      expect(page.container.querySelector(".edit-blocked")).toBeNull()
      page.unmount()
    }
  })

  it("un borrador de un proceso de sílabos finalizado se ve como formulario, sin poder editarlo", async () => {
    const draft = syllabus("borrador")
    draft.editable = false
    draft.edit_block_reason = "El proceso de sílabos finalizó"
    draft.edit_blocked_by_convocation = true
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: draft })
    const page = mountPage()
    await flush()

    expect(page.container.querySelector("#field-field-1")).not.toBeNull()
    expect(page.container.querySelector("section.teacher-form")).not.toBeNull()
    expect(buttonNamed(page, "Firmar y enviar")).toBeUndefined()
    page.unmount()
  })

  it("un bloqueo que no es del proceso de sílabos sí muestra su motivo", async () => {
    const draft = syllabus("borrador")
    draft.editable = false
    draft.edit_block_reason = "No tiene una asignación vigente para editar este sílabo"
    draft.edit_blocked_by_convocation = false
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: draft })
    const page = mountPage()
    await flush()

    expect(page.container.querySelector(".edit-blocked")!.textContent).toContain("No tiene una asignación vigente")
    page.unmount()
  })

  it("queda sin poder editar, con el mismo aspecto, si un guardado es rechazado por pausa", async () => {
    vi.useFakeTimers()
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: syllabus("borrador") })
    vi.mocked(saveTeacherAnswer).mockRejectedValue(new ApiError("This action is unauthorized", 403))
    const page = mountPage()
    await settle()

    await typeText(page, "Cambio local")
    await advance(700)
    await settle()

    expect(editors.props.get(editorIds(page)[0]!)!.disabled).toBe(true)
    expect(page.container.querySelector(".edit-blocked")!.textContent).toContain("El proceso de sílabos está en pausa. Podrá continuar la edición cuando se reanude")
    expect(buttonNamed(page, "Enviar")).toBeUndefined()
    page.unmount()
  })

  it("deja el campo pendiente tras un fallo y lo reenvía con Reintentar", async () => {
    vi.useFakeTimers()
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: syllabus("borrador") })
    vi.mocked(saveTeacherAnswer)
      .mockRejectedValueOnce(new ApiError("Error temporal", 500))
      .mockResolvedValueOnce({ version_bloqueo: 3, guardado_en: null })
    const page = mountPage()
    await settle()

    await typeText(page, "Cambio local")
    await advance(700)
    await settle()

    expect(page.container.querySelector(".save-status")!.textContent).toContain("Sin guardar")
    await click(buttonNamed(page, "Reintentar")!)

    expect(saveTeacherAnswer).toHaveBeenCalledTimes(2)
    expect(saveTeacherAnswer).toHaveBeenLastCalledWith("syllabus-1", "field-1", 2, doc("Cambio local"))
    expect(page.container.querySelector(".save-status")).toBeNull()
    page.unmount()
  })

  it("quita el aviso de una respuesta que el servidor rechazó en cuanto se corrige y se guarda", async () => {
    vi.useFakeTimers()
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: syllabus("borrador") })
    vi.mocked(saveTeacherAnswer)
      .mockRejectedValueOnce(new ApiError("Escriba en «Cupos» un número entero del 10 al 40", 422))
      .mockResolvedValueOnce({ version_bloqueo: 3, guardado_en: null })
    const page = mountPage()
    await settle()

    await typeText(page, "1")
    await advance(700)
    await settle()
    expect(page.container.textContent).toContain("un número entero del 10 al 40")

    await typeText(page, "15")
    await advance(700)
    await settle()
    expect(saveTeacherAnswer).toHaveBeenCalledTimes(2)
    expect(page.container.textContent).not.toContain("un número entero del 10 al 40")
    page.unmount()
  })

  it("lleva al inicio de sesión si un guardado falla por sesión caducada", async () => {
    vi.useFakeTimers()
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: syllabus("borrador") })
    vi.mocked(saveTeacherAnswer).mockRejectedValue(new ApiError("CSRF token mismatch", 419))
    const page = mountPage()
    await settle()

    await typeText(page, "Cambio local")
    await advance(700)
    await settle()

    expect(handleUnauthorized).toHaveBeenCalled()
    expect(page.container.querySelector(".save-status")!.textContent).toContain("Sin guardar")
    page.unmount()
  })

  it("guarda lo pendiente al salir de la página en lugar de descartarlo", async () => {
    vi.useFakeTimers()
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: syllabus("borrador") })
    vi.mocked(saveTeacherAnswer).mockResolvedValue({ version_bloqueo: 3, guardado_en: null })
    const page = mountPage()
    await settle()

    await typeText(page, "Antes de salir")
    const event = new Event("beforeunload", { cancelable: true })
    window.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)

    leaveThroughLink()
    await settle()

    expect(saveTeacherAnswer).toHaveBeenCalledWith("syllabus-1", "field-1", 2, doc("Antes de salir"))
    expect(navigation.push).toHaveBeenCalledWith("/docente/mis-silabos")
    page.unmount()
  })

  it.each([
    { button: "Seguir editando", allowed: false },
    { button: "Salir", allowed: true },
  ])("pide confirmación al fallar el guardado y permite decidir: $button", async ({ button, allowed }) => {
    vi.useFakeTimers()
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: syllabus("borrador") })
    vi.mocked(saveTeacherAnswer).mockRejectedValue(new ApiError("Error temporal", 500))
    const page = mountPage()
    await settle()

    await typeText(page, "Antes de salir")
    leaveThroughLink()
    await settle()
    const choice = dialogButton(button)
    expect(choice).toBeDefined()
    await click(choice!)
    if (allowed) expect(navigation.push).toHaveBeenCalledWith("/docente/mis-silabos")
    else expect(navigation.push).not.toHaveBeenCalled()
    page.unmount()
  })

  it("marca con asterisco solo el campo del docente que el servidor exige", async () => {
    const detail = syllabus("borrador", "docente")
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: detail })
    const required = mountPage()
    await flush()
    expect(required.container.querySelector("#field-field-1")!.textContent).toContain("*")
    required.unmount()

    detail.sections[0]!.fields[0]!.required = false
    const optional = mountPage()
    await flush()
    expect(optional.container.querySelector("#field-field-1")!.textContent).not.toContain("*")
    optional.unmount()
  })

  it("al enviar con faltantes resume arriba lo que falta, marca su pestaña y cada aviso lleva a su campo", async () => {
    window.HTMLElement.prototype.scrollIntoView = vi.fn()
    const detail = syllabus("borrador", "docente")
    detail.sections.push({
      id: "section-2",
      key: "bibliografia",
      title: "Bibliografía",
      description: null,
      orientation: "portrait",
      fields: [field("field-2", "docente", { key: "bibliografia_basica", label: "Bibliografía básica", value: null })],
    })
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: detail })
    vi.mocked(validateTeacherSyllabus).mockResolvedValue({
      message: "Validación completada",
      validation: {
        version_bloqueo: 2,
        blocking_errors: 1,
        warnings: 0,
        results: [{ field_id: "field-1", code: "campo_obligatorio_faltante", severity: "error", message: "«Contenido» está vacío. Complételo antes de enviar." }],
      },
    })
    const page = mountPage()
    await flush()
    const summary = (): HTMLElement | null => page.container.querySelector("[data-validation-summary]")
    const tab = (title: string): Element => [...page.container.querySelectorAll('[role="tab"]')].find((candidate) => candidate.textContent?.includes(title))!
    expect(summary()).toBeNull()

    await openTab(page, "Bibliografía")
    await click(buttonNamed(page, "Enviar")!)

    expect(submitTeacherSyllabus).not.toHaveBeenCalled()
    expect(summary()!.textContent).toContain("Falta 1 elemento por completar")
    expect(tab("Descripción").textContent).toContain("1 por completar")
    expect(tab("Bibliografía").textContent).not.toContain("por completar")
    expect(page.container.querySelector("#field-field-1")!.getAttribute("data-invalid")).toBe("true")

    await openTab(page, "Bibliografía")
    expect(page.container.querySelector("#field-field-1")).toBeNull()
    const link = [...summary()!.querySelectorAll("button")].find((button) => button.textContent?.includes("«Contenido» está vacío"))!
    await click(link)
    expect(tab("Descripción").getAttribute("aria-selected")).toBe("true")
    expect(page.container.querySelector("#field-field-1")).not.toBeNull()

    await typeText(page, "Contenido nuevo")
    expect(summary()).toBeNull()
    expect(tab("Descripción").textContent).not.toContain("por completar")
    page.unmount()
  })

  it("lo que falta al enviar también sale en «Vista previa», y el aviso lleva al campo", async () => {
    window.HTMLElement.prototype.scrollIntoView = vi.fn()
    const detail = syllabus("borrador", "docente")
    detail.sections[0]!.fields[0]!.value = null
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: detail })
    vi.mocked(validateTeacherSyllabus).mockResolvedValue({
      message: "Validación completada",
      validation: {
        version_bloqueo: 2,
        blocking_errors: 1,
        warnings: 0,
        results: [{ field_id: "field-1", code: "campo_obligatorio_faltante", severity: "error", message: "«Contenido» está vacío. Complételo antes de enviar." }],
      },
    })
    const page = mountPage()
    await flush()
    const summary = (): HTMLElement | null => page.container.querySelector("[data-validation-summary]")

    await click(buttonNamed(page, "Enviar")!)
    expect(submitTeacherSyllabus).not.toHaveBeenCalled()
    await click(buttonNamed(page, "Vista previa")!)

    expect(preview(page)).not.toBeNull()
    expect(summary()!.textContent).toContain("Falta 1 elemento por completar")
    expect(summary()!.textContent).toContain("«Contenido» está vacío. Complételo antes de enviar.")
    expect(summary()!.compareDocumentPosition(preview(page)!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const link = [...summary()!.querySelectorAll("button")].find((button) => button.textContent?.includes("«Contenido» está vacío"))!
    await click(link)
    expect(preview(page)).toBeNull()
    expect(buttonNamed(page, "Vista previa")!.getAttribute("aria-pressed")).toBe("false")
    expect(page.container.querySelector("#field-field-1")!.getAttribute("data-invalid")).toBe("true")
    expect(summary()!.textContent).toContain("Falta 1 elemento por completar")
    page.unmount()
  })

  it("una sección a la vez: con la 1 vacía, la 2 está bloqueada y «Siguiente» marca lo que falta sin avanzar", async () => {
    window.HTMLElement.prototype.scrollIntoView = vi.fn()
    const detail = syllabus("borrador", "docente")
    detail.sections[0]!.fields[0]!.value = null
    detail.sections.push({
      id: "section-2",
      key: "bibliografia",
      title: "Bibliografía",
      description: null,
      orientation: "portrait",
      fields: [field("field-2", "docente", { key: "bibliografia_basica", label: "Bibliografía básica" })],
    })
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: detail })
    const page = mountPage()
    await flush()
    const tab = (title: string): Element => [...page.container.querySelectorAll('[role="tab"]')].find((candidate) => candidate.textContent?.includes(title))!

    expect(tab("Bibliografía").hasAttribute("data-locked")).toBe(true)
    expect(tab("Bibliografía").hasAttribute("disabled")).toBe(true)
    expect(tab("Bibliografía").hasAttribute("title")).toBe(false)
    const hint = `Complete «${stepName(tab("Descripción"))}» para abrir esta sección`
    expect(tab("Bibliografía").textContent).toContain(` (bloqueada: ${hint})`)
    const lockedArea = tab("Bibliografía").parentElement!
    expect(lockedArea).toHaveClass("cursor-not-allowed")
    fireEvent.pointerMove(lockedArea)
    await vi.waitFor(() => expect(document.querySelector('[data-slot="tooltip-content"]')?.textContent).toContain(hint))
    await openTab(page, "Bibliografía")
    expect(tab("Descripción").getAttribute("aria-selected")).toBe("true")

    await click(buttonNamed(page, "Siguiente")!)
    expect(tab("Descripción").getAttribute("aria-selected")).toBe("true")
    expect(page.container.querySelector("#field-field-1")!.getAttribute("data-invalid")).toBe("true")
    expect(page.container.textContent).toContain("Este campo es obligatorio.")

    await typeText(page, "Contenido nuevo")
    expect(page.container.textContent).not.toContain("Este campo es obligatorio.")
    expect(tab("Bibliografía").hasAttribute("data-locked")).toBe(false)
    await click(buttonNamed(page, "Siguiente")!)
    expect(tab("Bibliografía").getAttribute("aria-selected")).toBe("true")

    await openTab(page, "Descripción")
    expect(tab("Descripción").getAttribute("aria-selected")).toBe("true")
    page.unmount()
  })

  it("cuando solo falta su firma lo dice el estado y ofrece «Firmar y finalizar», sin repetir el aviso", async () => {
    const draft = syllabus("en_revision")
    draft.review_stage = "docente"
    draft.estado_visible = "pendiente_firma_docente"
    draft.pendiente_de_mi = true
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: draft })
    const page = mountPage()
    await flush()
    expect(page.container.textContent).toContain("Estado:Pendiente de firma docente")
    expect(buttonNamed(page, "Firmar y finalizar")).toBeDefined()
    // El aviso de antes decía lo mismo que la cabecera, así que se quitó.
    expect(page.container.textContent).not.toContain("Solo falta su firma")
    page.unmount()

    const waiting = syllabus("en_revision")
    waiting.review_stage = "coordinacion"
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: waiting })
    const other = mountPage()
    await flush()
    expect(other.container.textContent).toContain("Estado:En coordinación")
    expect(buttonNamed(other, "Firmar y finalizar")).toBeUndefined()
    other.unmount()
  })

  it("«Descargar» solo está en la cabecera cuando todo el proceso terminó, y baja el PDF aprobado", async () => {
    for (const state of ["borrador", "en_revision", "correccion_solicitada"] as const) {
      vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: syllabus(state) })
      const page = mountPage()
      await flush()
      expect(buttonNamed(page, "Descargar"), state).toBeUndefined()
      page.unmount()
    }

    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: syllabus("aprobado") })
    const page = mountPage()
    await flush()
    const download = buttonNamed(page, "Descargar")!
    expect(download).toBeDefined()
    const saved: string[] = []
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      saved.push(this.download)
    })
    await click(download)
    await flush()
    expect(saved).toEqual(["Sílabo Inteligencia Artificial.pdf"])
    anchorClick.mockRestore()
    page.unmount()
  })

  it("si el documento aún se está preparando, «Descargar» lo dice en vez de fallar callado", async () => {
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: syllabus("aprobado") })
    vi.mocked(getTeacherSyllabusPdf).mockRejectedValue(new ApiError("Preparando", 409))
    const page = mountPage()
    await flush()
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined)
    await click(buttonNamed(page, "Descargar")!)
    await flush()
    expect(anchorClick).not.toHaveBeenCalled()
    anchorClick.mockRestore()
    vi.mocked(getTeacherSyllabusPdf).mockImplementation(async () => new Blob(["%PDF-"]))
    page.unmount()
  })

  it("tras «Recargar borrador» sale sin preguntar por cambios sin guardar", async () => {
    vi.useFakeTimers()
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: syllabus("borrador") })
    vi.mocked(saveTeacherAnswer).mockRejectedValue(new ApiError("El borrador cambió", 409))
    const page = mountPage()
    await settle()

    await typeText(page, "Cambio local")
    await advance(700)
    await settle()
    const savesBeforeReload = vi.mocked(saveTeacherAnswer).mock.calls.length
    await click(page.container.querySelector(".feedback.error button")!)
    await settle()
    expect(page.container.querySelector(".feedback.error")).toBeNull()

    const event = new Event("beforeunload", { cancelable: true })
    window.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(false)
    const link = document.createElement("a")
    link.href = "/docente/mis-silabos"
    document.body.append(link)
    const leaving = new MouseEvent("click", { bubbles: true, cancelable: true })
    link.dispatchEvent(leaving)
    link.remove()
    await settle()
    expect(leaving.defaultPrevented).toBe(false)
    expect(document.body.textContent).not.toContain("Hay cambios sin guardar")
    expect(saveTeacherAnswer).toHaveBeenCalledTimes(savesBeforeReload)
    page.unmount()
  })

  it("«Siguiente» y «Anterior» recorren las secciones como las pestañas", async () => {
    window.HTMLElement.prototype.scrollIntoView = vi.fn()
    const detail = syllabus("borrador", "docente")
    detail.sections.push({
      id: "section-2",
      key: "bibliografia",
      title: "Bibliografía",
      description: null,
      orientation: "portrait",
      fields: [field("field-2", "docente", { key: "bibliografia_basica", label: "Bibliografía básica" })],
    })
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: detail })
    const page = mountPage()
    await flush()
    expect(buttonNamed(page, "Anterior")).toBeUndefined()
    expect(buttonNamed(page, "Siguiente")!.closest(".teacher-form")).toBeNull()
    expect(buttonNamed(page, "Enviar")).toBeUndefined()

    await click(buttonNamed(page, "Siguiente")!)
    expect(page.container.querySelector("#field-field-2")).not.toBeNull()
    expect(page.container.querySelector("#field-field-1")).toBeNull()
    expect(buttonNamed(page, "Siguiente")).toBeUndefined()
    expect(buttonNamed(page, "Enviar")!.closest('nav[aria-label="Secciones anterior y siguiente"]')).not.toBeNull()

    await click(buttonNamed(page, "Anterior")!)
    expect(page.container.querySelector("#field-field-1")).not.toBeNull()
    page.unmount()
  })

  it("tras un comentario de biblioteca el docente edita todo el sílabo y lo reenvía a revisión", async () => {
    const detail = syllabus("correccion_solicitada")
    detail.sections.push({
      id: "section-2",
      key: "bibliografia",
      title: "Bibliografía",
      description: null,
      orientation: "portrait",
      fields: [field("field-2", "docente", { key: "bibliografia_basica", label: "Bibliografía básica" })],
    })
    detail.review_comments = [
      { stage: "biblioteca", comment: "Comentario anterior", commented_at: "2026-09-20T09:00:00-05:00", commented_by: "Biblioteca Demo", revision_number: 1 },
      { stage: "biblioteca", comment: "La 10.ª edición no está disponible", commented_at: "2026-09-29T09:00:00-05:00", commented_by: "Biblioteca Demo", revision_number: 2 },
    ]
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: detail })
    const page = mountPage()
    await flush()

    expect(page.container.querySelector("#input-field-1")).not.toBeNull()
    await openTab(page, "Bibliografía")
    expect(page.container.querySelector("#input-field-2")).not.toBeNull()
    expect(page.container.querySelector(".library-correction")).toBeNull()
    expect(page.container.querySelector('button[aria-label="Comentarios"]')).toBeNull()
    expect(page.container.querySelector(".review-comment")!.textContent).toContain("La 10.ª edición no está disponible")
    expect(page.container.textContent).not.toContain("Comentario anterior")
    expect(buttonNamed(page, "Reenviar bibliografía")).toBeUndefined()
    expect(buttonNamed(page, "Enviar")).toBeDefined()
    await click(buttonNamed(page, "Enviar")!)
    expect(document.body.textContent).toContain("¿Enviar a revisión?")
    expect(document.body.textContent).toContain("Verifique que atendió las correcciones solicitadas por Biblioteca")
    expect(document.body.textContent).not.toContain("Pasa directo a biblioteca")
    page.unmount()
  })

  it("mientras carga un sílabo enviado gira el indicador de carga", async () => {
    window.sessionStorage.setItem(SYLLABUS_PREVIEW_KEY, "syllabus-1")
    vi.mocked(getTeacherSyllabus).mockReturnValue(new Promise(() => undefined))
    const page = mountPage()
    await flush()

    expect(page.container.querySelector("[data-preview-loading]")).not.toBeNull()
    page.unmount()
  })

  it("al aprobar Coordinación firma y finaliza la revisión", async () => {
    const draft = syllabus("en_revision")
    draft.review_stage = "docente"
    const sent = syllabus("aprobado")
    sent.signatures = [{ role: "docente", name: "Docente Demo", signed_at: "2026-09-16T10:00:00Z" }]
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: draft })
    vi.mocked(getTeacherSigningStatement).mockResolvedValue({ statement: "silabos-ueb|silabo:syllabus-1|accion:envio_docente|huella:abc", required: true })
    vi.mocked(submitTeacherSyllabus).mockResolvedValue({ message: "Enviado", syllabus: sent })
    const page = mountPage()
    await flush()

    expect(buttonNamed(page, "Enviar")).toBeUndefined()
    await click(buttonNamed(page, "Firmar y finalizar")!)
    await fillSignatureDialog(makeTestP12("DOCENTE DEMO", "clave"), "clave")
    await confirmSignatureDialog()

    expect(getTeacherSigningStatement).toHaveBeenCalledWith("syllabus-1", 2)
    expect(submitTeacherSyllabus).toHaveBeenCalledWith("syllabus-1", 2, expect.any(String), {
      statement: "silabos-ueb|silabo:syllabus-1|accion:envio_docente|huella:abc",
      cms: expect.stringMatching(/^[A-Za-z0-9+/]+=*$/),
    }, expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/))
    await waitFor(() => expect(navigation.push).toHaveBeenCalledWith("/docente/mis-silabos"))
    page.unmount()
  })

  it("ofrece recargar si la revisión cambia durante la firma final", async () => {
    const draft = syllabus("en_revision")
    draft.review_stage = "docente"
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: draft })
    vi.mocked(getTeacherSigningStatement).mockRejectedValue(new ApiError("El sílabo cambió", 409))
    const page = mountPage()
    await flush()

    await click(buttonNamed(page, "Firmar y finalizar")!)
    await fillSignatureDialog(makeTestP12("DOCENTE DEMO", "clave"), "clave")
    await confirmSignatureDialog()
    await flush()

    expect(submitTeacherSyllabus).not.toHaveBeenCalled()
    expect(page.container.querySelector(".feedback.error button")?.textContent).toBe("Recargar borrador")
    page.unmount()
  })

  it("si el proceso se cierra mientras firma, la ventana sigue abierta y dice por qué", async () => {
    const draft = syllabus("en_revision")
    draft.review_stage = "docente"
    const closed = "El proceso de sílabos está cerrado: la revisión queda solo para consulta y no admite decisiones"
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: draft })
    vi.mocked(getTeacherSigningStatement).mockRejectedValue(new ApiError(`${closed}.`, 403))
    const page = mountPage()
    await flush()

    await click(buttonNamed(page, "Firmar y finalizar")!)
    await fillSignatureDialog(makeTestP12("DOCENTE DEMO", "clave"), "clave")
    await confirmSignatureDialog()

    expect(document.querySelector('[role="dialog"]')!.textContent).toContain(closed)
    expect(submitTeacherSyllabus).not.toHaveBeenCalled()
    page.unmount()
  })

  it("muestra en el diálogo el error de firma del envío", async () => {
    const draft = syllabus("en_revision")
    draft.review_stage = "docente"
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: draft })
    vi.mocked(getTeacherSigningStatement).mockResolvedValue({ statement: "silabos-ueb|silabo:syllabus-1|accion:envio_docente|huella:abc", required: true })
    vi.mocked(submitTeacherSyllabus).mockRejectedValue(new ApiError("Datos inválidos", 422, { signature: ["El certificado está vencido"] }))
    const page = mountPage()
    await flush()

    await click(buttonNamed(page, "Firmar y finalizar")!)
    await fillSignatureDialog(makeTestP12("DOCENTE DEMO", "clave"), "clave")
    await confirmSignatureDialog()

    expect(document.querySelector('[role="dialog"]')!.textContent).toContain("El certificado está vencido")
    expect(page.container.querySelector(".feedback.error")).toBeNull()
    page.unmount()
  })

  it("el sílabo aprobado se ve como documento con su PDF", async () => {
    const approved = { ...syllabus("en_revision"), state: "aprobado" as const, approved_revision_id: "revision-9" }
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: approved })
    const page = mountPage()
    await flush()

    expect(preview(page)).not.toBeNull()
    expect(buttonNamed(page, "Ver PDF")).toBeUndefined()
    expect(buttonNamed(page, "Asistente")).toBeUndefined()
    expect(page.container.querySelector('a[href*="documentos"]')).toBeNull()
    expect(buttonNamed(page, "Firmar")).toBeUndefined()
    page.unmount()
  })

  it("al copiar, el diálogo se desvanece nombrando todavía el paralelo", async () => {
    simulateExitAnimation()
    const draft = syllabus("borrador")
    draft.copy_sources = [{ id: "syllabus-2", parallel: "B", state: "borrador" }]
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: draft })
    vi.mocked(copyTeacherSyllabus).mockResolvedValue({ message: "Contenido copiado", syllabus: syllabus("borrador") })
    const page = mountPage()
    await flush()
    await chooseMoreMenuItem(page, "Copiar desde paralelo B")
    const dialog = (): HTMLElement => [...document.body.querySelectorAll<HTMLElement>('[role="dialog"]')].find((item) => item.textContent?.includes("Copiar contenido"))!

    await click([...dialog().querySelectorAll("button")].find((button) => button.textContent?.includes("Copiar contenido"))!)

    expect(dialog().dataset.state).toBe("closed")
    expect(dialog().textContent).toContain("¿Copiar desde el paralelo B?")
    page.unmount()
  })

  it("tras enviar, vuelve a la lista solo cuando el diálogo terminó de cerrarse", async () => {
    const sent = syllabus("en_revision")
    vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: syllabus("borrador") })
    vi.mocked(submitTeacherSyllabus).mockResolvedValue({ message: "Enviado", syllabus: sent })
    const page = mountPage()
    await flush()
    await click(buttonNamed(page, "Enviar")!)

    await click(dialogButton("Enviar")!)
    expect(submitTeacherSyllabus).toHaveBeenCalled()
    expect(navigation.push).not.toHaveBeenCalled()

    await act(async () => { await new Promise((resolve) => setTimeout(resolve, DIALOG_EXIT_MS)) })
    await flush()
    expect(navigation.push).toHaveBeenCalledWith("/docente/mis-silabos")
    page.unmount()
  })

  describe("lo que no alcanzó a guardarse", () => {
    const KEY = "silabos-sin-guardar:user-1:syllabus-1"
    const kept = (): Record<string, { answer: DocumentNode; base: string }> => JSON.parse(window.localStorage.getItem(KEY) ?? "{}")
    const keepText = (text: string, base: DocumentNode | null, sent = 0): void =>
      window.localStorage.setItem(KEY, JSON.stringify({ "field-1": { label: "Contenido", answer: doc(text), base: stableJson(base), sent, at: Date.UTC(2026, 11, 25, 15, 12) } }))
    const notice = (page: Page): HTMLElement | null => page.container.querySelector("[data-unsaved-answers]")
    const written = (page: Page): unknown => editors.props.get(editorIds(page)[0]!)!.value

    beforeEach(() => {
      vi.useFakeTimers()
      window.localStorage.clear()
      sessionState.replace({ user: { id: "user-1", name: "Docente", email: "", email_verified: true, can_edit_identity: false }, active_role: null, available_roles: [] })
      vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: syllabus("borrador") })
      vi.mocked(saveTeacherAnswer).mockResolvedValue({ version_bloqueo: 3, guardado_en: null })
    })

    afterEach(() => {
      sessionState.clear()
      window.localStorage.clear()
    })

    it("queda en el equipo mientras se guarda y se borra al confirmarse", async () => {
      const page = mountPage()
      await settle()
      await typeText(page, "Recién escrito")
      expect(kept()["field-1"]!.answer).toEqual(doc("Recién escrito"))
      await advance(700)
      await settle()
      expect(saveTeacherAnswer).toHaveBeenCalledTimes(1)
      expect(window.localStorage.getItem(KEY)).toBeNull()
      page.unmount()
    })

    it("al salir con «Atrás» justo después de escribir, se guarda igual", async () => {
      const page = mountPage()
      await settle()
      await typeText(page, "Lo último")
      page.unmount()
      await settle()
      expect(saveTeacherAnswer).toHaveBeenCalledWith("syllabus-1", "field-1", 2, doc("Lo último"))
      expect(window.localStorage.getItem(KEY)).toBeNull()
    })

    it("sin conexión lo dice, reintenta solo cada vez más espaciado y, al volver internet, enseguida", async () => {
      vi.mocked(saveTeacherAnswer).mockRejectedValue(new TypeError("Failed to fetch"))
      const page = mountPage()
      await settle()
      await typeText(page, "Escrito sin internet")
      await advance(700)
      await settle()
      const lost = (): HTMLElement | null => page.container.querySelector("[data-unreachable]")
      expect(lost()!.textContent).toContain("Lo que escribe queda en este equipo y se guardará al restablecerse la conexión")
      expect(page.container.querySelector(".feedback.error")).toBeNull()

      const tries = (): number => vi.mocked(saveTeacherAnswer).mock.calls.length
      expect(tries()).toBe(1)
      await advance(3_000)
      expect(tries()).toBe(2)
      await advance(3_000)
      expect(tries()).toBe(2)
      await advance(3_000)
      expect(tries()).toBe(3)

      vi.mocked(saveTeacherAnswer).mockResolvedValue({ version_bloqueo: 3, guardado_en: null })
      await act(async () => void window.dispatchEvent(new Event("online")))
      await settle()
      expect(tries()).toBe(4)
      expect(lost()).toBeNull()
      expect(page.container.querySelector(".save-status")).toBeNull()
      expect(window.localStorage.getItem(KEY)).toBeNull()
      page.unmount()
    })

    it("si no llegó a guardarse, al volver a abrir el sílabo se recupera y se guarda", async () => {
      const info = vi.spyOn(toast, "info").mockClear()
      keepText("Antes de que se apagara el equipo", doc("Texto enviado"))
      const page = mountPage()
      await settle()
      expect(written(page)).toEqual(doc("Antes de que se apagara el equipo"))
      expect(info).toHaveBeenCalledWith("Se recuperó una respuesta que no se había guardado")
      expect(notice(page)).toBeNull()
      await advance(700)
      await settle()
      expect(saveTeacherAnswer).toHaveBeenCalledWith("syllabus-1", "field-1", 2, doc("Antes de que se apagara el equipo"))
      expect(window.localStorage.getItem(KEY)).toBeNull()
      page.unmount()
    })

    it.each([
      { cual: "cambió la respuesta en otra parte", base: doc("Lo que había antes"), sent: 0 },
      { cual: "se envió después desde otro equipo", base: doc("Texto enviado"), sent: 3 },
    ])("si $cual, no pisa nada: muestra lo escrito y pregunta", async ({ base, sent }) => {
      keepText("Mi versión", base, sent)
      const page = mountPage()
      await settle()
      expect(written(page)).toEqual(doc("Texto enviado"))
      expect(notice(page)!.textContent).toContain("Hay una respuesta sin guardar en este equipo")
      expect(notice(page)!.textContent).toContain("Mi versión")
      await advance(5_000)
      expect(saveTeacherAnswer).not.toHaveBeenCalled()

      window.HTMLElement.prototype.scrollIntoView = vi.fn()
      await click(buttonNamed(page, "Usar esta respuesta")!)
      expect(notice(page)).toBeNull()
      expect(written(page)).toEqual(doc("Mi versión"))
      await advance(700)
      await settle()
      expect(saveTeacherAnswer).toHaveBeenCalledWith("syllabus-1", "field-1", 2, doc("Mi versión"))
      page.unmount()
    })

    it("«Descartar» la olvida para siempre", async () => {
      keepText("Mi versión", doc("Lo que había antes"))
      const page = mountPage()
      await settle()
      await click(buttonNamed(page, "Descartar")!)
      expect(notice(page)).toBeNull()
      expect(window.localStorage.getItem(KEY)).toBeNull()
      expect(written(page)).toEqual(doc("Texto enviado"))
      page.unmount()
    })

    it("ante un conflicto en el mismo campo, al recargar ofrece lo que no se guardó", async () => {
      const changed = syllabus("borrador")
      changed.version_bloqueo = 5
      changed.sections[0]!.fields[0]!.value = doc("Texto de otra ventana")
      vi.mocked(getTeacherSyllabus).mockResolvedValueOnce({ syllabus: syllabus("borrador") }).mockResolvedValue({ syllabus: changed })
      vi.mocked(saveTeacherAnswer).mockRejectedValue(new ApiError("El borrador cambió", 409))
      const page = mountPage()
      await settle()
      await typeText(page, "Lo de esta ventana")
      await advance(700)
      await settle()
      await click(buttonNamed(page, "Recargar borrador")!)
      expect(written(page)).toEqual(doc("Texto de otra ventana"))
      expect(notice(page)!.textContent).toContain("Lo de esta ventana")
      page.unmount()
    })

    it("si ya no se puede editar, dice el motivo real y qué no se guardó, y lo recupera cuando se pueda", async () => {
      const late = { ...syllabus("borrador"), editable: false, edit_block_reason: "El plazo de entrega venció. Solicite una prórroga a Administración." } as SyllabusDetail
      vi.mocked(getTeacherSyllabus).mockResolvedValueOnce({ syllabus: syllabus("borrador") }).mockResolvedValue({ syllabus: late })
      vi.mocked(saveTeacherAnswer).mockRejectedValue(new ApiError("No tiene permiso", 403))
      const page = mountPage()
      await settle()
      await typeText(page, "Escrito justo al vencer")
      await advance(700)
      await settle()
      expect(page.container.querySelector(".edit-blocked")!.textContent).toContain("El plazo de entrega venció")
      expect(page.container.textContent).not.toContain("en pausa")
      expect(notice(page)!.textContent).toContain("Se guardará cuando el sílabo admita cambios")
      expect(notice(page)!.textContent).toContain("Escrito justo al vencer")
      expect(notice(page)!.querySelector("button")).toBeNull()
      page.unmount()

      vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: syllabus("borrador") })
      const later = mountPage()
      await settle()
      expect(written(later)).toEqual(doc("Escrito justo al vencer"))
      later.unmount()
    })

    it("con la sesión caducada, lo escrito espera en el equipo", async () => {
      vi.mocked(saveTeacherAnswer).mockRejectedValue(new ApiError("Unauthenticated", 401))
      const page = mountPage()
      await settle()
      await typeText(page, "Después de cuatro horas")
      await advance(700)
      await settle()
      expect(handleUnauthorized).toHaveBeenCalled()
      page.unmount()
      await settle()
      expect(kept()["field-1"]!.answer).toEqual(doc("Después de cuatro horas"))
    })

    it("si el servidor guardó pero su respuesta se perdió, el reintento no es un conflicto: sigue con lo escrito", async () => {
      const stored = syllabus("borrador")
      stored.version_bloqueo = 3
      stored.sections[0]!.fields[0]!.value = doc("Primera parte")
      vi.mocked(getTeacherSyllabus).mockResolvedValueOnce({ syllabus: syllabus("borrador") }).mockResolvedValue({ syllabus: stored })
      vi.mocked(saveTeacherAnswer).mockRejectedValueOnce(new TypeError("Failed to fetch")).mockRejectedValueOnce(new ApiError("El borrador cambió", 409)).mockResolvedValue({ version_bloqueo: 4, guardado_en: null })
      const page = mountPage()
      await settle()
      await typeText(page, "Primera parte")
      await advance(700)
      await settle()
      await typeText(page, "Primera parte y segunda")
      await advance(3_700)
      await settle()
      expect(page.container.textContent).not.toContain("cambió en otra sesión")
      expect(saveTeacherAnswer).toHaveBeenLastCalledWith("syllabus-1", "field-1", 3, doc("Primera parte y segunda"))
      expect(page.container.querySelector("[data-unreachable]")).toBeNull()
      expect(window.localStorage.getItem(KEY)).toBeNull()
      page.unmount()
    })

    it("y si la página se cerró entre medio, al volver se recupera sin preguntar", async () => {
      window.localStorage.setItem(KEY, JSON.stringify({ "field-1": { label: "Contenido", answer: doc("Primera parte y segunda"), base: stableJson(doc("De antes")), tried: [stableJson(doc("Texto enviado"))], sent: 0, at: Date.UTC(2026, 11, 25) } }))
      const page = mountPage()
      await settle()
      expect(notice(page)).toBeNull()
      expect(written(page)).toEqual(doc("Primera parte y segunda"))
      page.unmount()
    })

    it("«Sin conexión» se quita en cuanto el servidor responde, aunque sea para negarse", async () => {
      const late = { ...syllabus("borrador"), editable: false, edit_block_reason: "El plazo de entrega venció." } as SyllabusDetail
      vi.mocked(getTeacherSyllabus).mockResolvedValueOnce({ syllabus: syllabus("borrador") }).mockResolvedValue({ syllabus: late })
      vi.mocked(saveTeacherAnswer).mockRejectedValueOnce(new TypeError("Failed to fetch")).mockRejectedValue(new ApiError("No tiene permiso", 403))
      const page = mountPage()
      await settle()
      await typeText(page, "Escrito al vencer")
      await advance(700)
      await settle()
      expect(page.container.querySelector("[data-unreachable]")).not.toBeNull()
      await advance(3_000)
      await settle()
      expect(page.container.querySelector("[data-unreachable]")).toBeNull()
      expect(notice(page)!.textContent).toContain("Escrito al vencer")
      page.unmount()
    })

    it("si la pregunta cambió de tipo, lo del equipo se adapta como lo hace el servidor", async () => {
      const list = syllabus("borrador")
      const template = questionDocument(formQuestionSchema.parse({ clave: "contenido", nombre: "Contenido", tipo: "lista", obligatoria: false }))
      list.sections[0]!.fields = [field("field-1", "docente", { key: "contenido", template, value: null })]
      vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: list })
      keepText("Primer tema", null)
      const page = mountPage()
      await settle()
      await advance(700)
      await settle()
      expect(notice(page)).toBeNull()
      expect(saveTeacherAnswer).toHaveBeenCalledWith("syllabus-1", "field-1", 2, ["Primer tema"])
      page.unmount()
    })

    it("si otra ventana envió el sílabo, igual muestra lo que quedó aquí para poder copiarlo", async () => {
      keepText("Párrafo que no salió", doc("Texto enviado"))
      vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: syllabus("en_revision") })
      const page = mountPage()
      await settle()
      expect(notice(page)!.textContent).toContain("El sílabo ya no admite cambios. Copie lo que necesite conservar antes de descartarlo")
      expect(notice(page)!.textContent).toContain("Párrafo que no salió")
      expect(buttonNamed(page, "Usar esta respuesta")).toBeUndefined()
      await click(buttonNamed(page, "Descartar")!)
      expect(window.localStorage.getItem(KEY)).toBeNull()
      page.unmount()
    })

    it("si el sílabo ya no existe porque cambió el docente, lo dice y deja copiar lo escrito", async () => {
      vi.mocked(getTeacherSyllabus).mockResolvedValueOnce({ syllabus: syllabus("borrador") }).mockRejectedValue(new ApiError("No se encontró el registro.", 404))
      vi.mocked(saveTeacherAnswer).mockRejectedValue(new ApiError("No se encontró el registro.", 404))
      const page = mountPage()
      await settle()
      await typeText(page, "Lo último de Ana")
      await advance(700)
      await settle()
      expect(notice(page)!.textContent).toContain("El sílabo ya no está a su cargo. Copie lo que necesite conservar antes de descartarlo")
      expect(notice(page)!.textContent).toContain("Lo último de Ana")
      page.unmount()
    })

    it("mientras llega la copia de otro paralelo no se puede escribir encima", async () => {
      const draft = syllabus("borrador")
      draft.copy_sources = [{ id: "syllabus-2", parallel: "B", state: "borrador" }]
      const copied = syllabus("borrador")
      copied.version_bloqueo = 3
      copied.sections[0]!.fields[0]!.value = doc("Lo copiado")
      let arrive: (value: { message: string; syllabus: SyllabusDetail }) => void = () => undefined
      vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: draft })
      vi.mocked(copyTeacherSyllabus).mockReturnValue(new Promise((resolve) => { arrive = resolve }))
      const page = mountPage()
      await settle()
      await chooseMoreMenuItem(page, "Copiar desde paralelo B")
      await click(dialogButton("Copiar contenido")!)
      expect(editors.props.get(editorIds(page)[0]!)!.disabled).toBe(true)
      await typeText(page, "Escrito mientras copiaba")
      await act(async () => arrive({ message: "Contenido copiado", syllabus: copied }))
      await settle()
      await advance(700)
      expect(written(page)).toEqual(doc("Lo copiado"))
      expect(saveTeacherAnswer).not.toHaveBeenCalled()
      expect(window.localStorage.getItem(KEY)).toBeNull()
      page.unmount()
    })

    it("cambiar de rol o cerrar sesión guarda antes lo pendiente", async () => {
      const page = mountPage()
      await settle()
      await typeText(page, "Antes de cambiar de rol")
      let saved: boolean | null = null
      await act(async () => {
        saved = await settlePendingWork()
      })
      expect(saved).toBe(true)
      expect(saveTeacherAnswer).toHaveBeenCalledWith("syllabus-1", "field-1", 2, doc("Antes de cambiar de rol"))
      page.unmount()
      expect(await settlePendingWork()).toBe(true)
    })
  })
})
