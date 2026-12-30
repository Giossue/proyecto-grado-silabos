import { onlineManager } from "@tanstack/react-query"
import { act, fireEvent, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client"
import { getTeacherSyllabus, saveTeacherAnswer, startTeacherSyllabus, submitTeacherSyllabus, validateTeacherSyllabus, type SyllabusDetail, type SyllabusField } from "@/api/syllabi"
import { getTeacherAssistant, sendTeacherAssistantMessage, startNewTeacherAssistantChat, type TeacherAssistantChat, type TeacherAssistantMessage, type TeacherAssistantSource } from "@/api/teacherAssistant"
import "@/components/domain/ai/TeacherAssistant"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { navigation } from "@/test/nextNavigation"
import { createTestQueryClient, flush, renderWithProviders } from "@/test/render"
import TeacherSyllabusDetailPage from "./TeacherSyllabusDetailPage"

vi.mock("next/navigation", async () => ({ ...(await import("@/test/nextNavigation")), useParams: () => ({ syllabus: "syllabus-1" }) }))
vi.mock("@/lib/unauthorized", () => ({ handleUnauthorized: vi.fn() }))
vi.mock("@/api/session", () => ({ getSession: vi.fn() }))
vi.mock("@/components/domain/ai/avatar/RobotAvatar", () => ({ RobotAvatar: ({ emotion }: { emotion: string }) => <span data-robot-avatar data-emotion={emotion} /> }))
vi.mock("@/api/support-documents", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getTeacherSupportDocuments: vi.fn(async () => ({ data: [{ id: "doc-1", title: "Guía", size: 10, uploaded_at: "2026-09-10T00:00:00Z" }] })),
}))
vi.mock("@/api/syllabi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/syllabi")>()),
  getTeacherSyllabus: vi.fn(),
  getTeacherSyllabusPdf: vi.fn(async () => new Blob(["%PDF-"])),
  saveTeacherAnswer: vi.fn(),
  startTeacherSyllabus: vi.fn(),
  submitTeacherSyllabus: vi.fn(),
  validateTeacherSyllabus: vi.fn(),
}))
vi.mock("@/api/teacherAssistant", () => ({
  getTeacherAssistant: vi.fn(),
  sendTeacherAssistantMessage: vi.fn(),
  startNewTeacherAssistantChat: vi.fn(),
}))

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

const doc = (text: string): DocumentNode => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] })

const field = (id: string, overrides: Partial<SyllabusField> = {}): SyllabusField => ({
  id, key: `campo_${id}`, label: `Rótulo ${id}`, quien_llena: "docente", required: true, teacher_editable: true, template: { type: "doc", content: [{ type: "paragraph" }] }, value: doc(`Texto de ${id}`), ...overrides,
})

const syllabus = (overrides: Partial<SyllabusDetail> = {}): SyllabusDetail => ({
  id: "syllabus-1",
  subject: "Inteligencia Artificial",
  code: "SW-01",
  convocation: "2026",
  period: "2026",
  state: "borrador",
  version_bloqueo: 2,
  iniciado_en: "2026-09-10T00:00:00Z",
  parallels: ["A"],
  teachers: ["Docente"],
  presentation: {
    appearance: { font_family: "Arial", body_font_size: 11, title_font_size: 16, section_font_size: 13, field_font_size: 11, text_color: "#172033", accent_color: "#075da9", table_header_background: "#dbe6f4", table_header_color: "#315f92", margin_cm: 2.5, orientation: "portrait", title_bold: true, title_italic: false, title_alignment: "center", section_bold: true, section_italic: false, section_alignment: "left", body_alignment: "left" },
    title: "PROGRAMA DE ASIGNATURA (SÍLABO)",
    logos: { institution: "/institution.png", faculty: "/faculty.png" },
  },
  sections: [{ id: "section-1", key: "descripcion", title: "Descripción", description: null, orientation: "portrait", fields: [field("field-1")] }],
  ...overrides,
}) as unknown as SyllabusDetail

const question: TeacherAssistantMessage = { id: "q-1", role: "usuario", status: "completado", content: "Deme ideas", error: null, created_at: "2026-11-27T10:00:00Z", sources: [] }
const answer = (overrides: Partial<TeacherAssistantMessage> = {}): TeacherAssistantMessage => ({
  id: "a-1", role: "asistente", status: "completado", content: "Revisé sus **objetivos**.", error: null, created_at: "2026-11-27T10:00:05Z", sources: [], ...overrides,
})

type Available = Extract<TeacherAssistantChat, { available: true }>
const chat = (overrides: Partial<Available> = {}): Available => ({ available: true, busy: false, messages: [], ...overrides })
const answered = (overrides: Partial<TeacherAssistantMessage> = {}): Available => chat({ messages: [question, answer(overrides)] })

const deferred = <T,>() => {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((done, fail) => {
    resolve = done
    reject = fail
  })
  return { promise, resolve, reject }
}

const saved = (version: number) => ({ version_bloqueo: version, guardado_en: null })

const mountPage = (queryClient = createTestQueryClient()) => renderWithProviders(<TeacherSyllabusDetailPage />, { queryClient })
type Page = ReturnType<typeof mountPage>

const settle = async (rounds = 4): Promise<void> => {
  if (vi.isFakeTimers()) {
    for (let round = 0; round < rounds; round += 1) await act(async () => { await vi.advanceTimersByTimeAsync(0) })
    return
  }
  await flush(rounds)
}

const advance = async (ms: number): Promise<void> => {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms) })
  await settle()
}

const open = async (detail: SyllabusDetail = syllabus()): Promise<Page> => {
  vi.mocked(getTeacherSyllabus).mockResolvedValue({ syllabus: detail })
  const page = mountPage()
  await settle()
  return page
}

type Tiptap = { state: { doc: { content: { size: number } } }; commands: { insertContentAt: (position: number, content: string) => void } }
const editorElement = (id: string): HTMLElement | null => document.getElementById(`input-${id}`)
const readyEditor = (id: string): HTMLElement | null => {
  const element = editorElement(id)
  return element && (element as unknown as { editor?: Tiptap }).editor ? element : null
}
const editorShown = async (id: string): Promise<HTMLElement> =>
  readyEditor(id) ??
  waitFor(() => {
    const element = readyEditor(id)
    if (!element) throw new Error(`editor ${id} not ready`)
    return element
  })
const locked = (id: string): boolean => editorElement(id)!.getAttribute("contenteditable") === "false"
const write = async (id: string, text: string): Promise<void> => {
  const element = await editorShown(id)
  const editor = (element as unknown as { editor: Tiptap }).editor
  act(() => {
    editor.commands.insertContentAt(editor.state.doc.content.size - 1, text)
  })
  await settle()
}
const textOf = (value: unknown): string => {
  const node = value as DocumentNode
  return node.text ?? (node.content ?? []).map(textOf).join("")
}

const toolButtons = (page: Page): HTMLButtonElement[] => [...page.container.querySelectorAll<HTMLButtonElement>('[data-tour="page-tools"] button')]
const assistantButton = (page: Page): HTMLButtonElement | undefined => page.container.querySelector<HTMLButtonElement>('[data-tour="teacher-assistant"]') ?? undefined
const pageButton = (page: Page, name: string): HTMLButtonElement | undefined =>
  [...page.container.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent?.trim() === name || button.getAttribute("aria-label") === name)
const panel = (): HTMLElement | null => document.body.querySelector<HTMLElement>('aside[aria-label="Asistente IA"]')
const panelButtons = (name: string, within: ParentNode = panel()!): HTMLButtonElement[] =>
  [...within.querySelectorAll<HTMLButtonElement>("button")].filter((button) => (button.getAttribute("aria-label") ?? button.textContent?.trim()) === name)
const panelButton = (name: string, within?: ParentNode): HTMLButtonElement | undefined => panelButtons(name, within ?? panel()!)[0]
const composer = (): HTMLTextAreaElement => panel()!.querySelector("textarea")!
const compose = (text: string): void => {
  fireEvent.change(composer(), { target: { value: text } })
}
const submitMessage = async (): Promise<void> => {
  fireEvent.submit(panel()!.querySelector("form")!)
  await settle(6)
}
const click = async (element: Element): Promise<void> => {
  fireEvent.click(element)
  await settle()
}
const openPanel = async (page: Page): Promise<void> => {
  await click(assistantButton(page)!)
}
const lastCall = (mock: { mock: { invocationCallOrder: number[] } }): number => mock.mock.invocationCallOrder.at(-1)!

beforeEach(() => {
  vi.useRealTimers()
  vi.mocked(getTeacherSyllabus).mockReset()
  vi.mocked(saveTeacherAnswer).mockReset().mockResolvedValue(saved(3))
  vi.mocked(startTeacherSyllabus).mockReset()
  vi.mocked(submitTeacherSyllabus).mockReset()
  vi.mocked(validateTeacherSyllabus).mockReset()
  vi.mocked(getTeacherAssistant).mockReset().mockResolvedValue(chat())
  vi.mocked(sendTeacherAssistantMessage).mockReset().mockResolvedValue({ message: "El pedido quedó registrado.", assistant_message_id: "a-1" })
  vi.mocked(startNewTeacherAssistantChat).mockReset().mockResolvedValue({ message: "Nuevo chat iniciado." })
  navigation.reset("/docente/mis-silabos/syllabus-1")
  window.sessionStorage.clear()
})

describe("«Asistente IA» en el sílabo del docente: disponibilidad", () => {
  it("con el interruptor apagado la pantalla queda igual: solo consulta si está disponible y no hace nada más", async () => {
    vi.useFakeTimers()
    vi.mocked(getTeacherAssistant).mockResolvedValue({ available: false })
    const page = await open()
    await advance(60_000)

    expect(toolButtons(page).map((button) => button.getAttribute("aria-label") ?? button.textContent)).toEqual(["Vista previa", "Más acciones"])
    expect(panel()).toBeNull()
    expect(page.container.textContent).not.toContain("Asistente")
    expect(getTeacherAssistant).toHaveBeenCalledTimes(1)
    expect(getTeacherAssistant).toHaveBeenCalledWith("syllabus-1")
    for (const other of [sendTeacherAssistantMessage, saveTeacherAnswer]) expect(other).not.toHaveBeenCalled()
    page.unmount()
  })

  it("disponible: el botón «Asistente IA» va en la cabecera antes de «Vista previa» y los tres puntos, sin abrir nada", async () => {
    const page = await open()
    const button = assistantButton(page)!

    expect(toolButtons(page).map((item) => item.getAttribute("aria-label") ?? item.textContent)).toEqual(["Asistente IA", "Vista previa", "Más acciones"])
    expect(button.closest('[data-tour="page-header"]')).not.toBeNull()
    expect(button.textContent).toBe("Asistente IA")
    expect(button.querySelector("svg")).not.toBeNull()
    expect(button.className).not.toMatch(/\bfixed\b|rounded-full|bottom-6/)
    expect(page.container.querySelector("[data-floating-anchor]")).toBeNull()
    expect(panel()).toBeNull()
    page.unmount()
  })

  it("mientras el asistente prepara una respuesta, el botón de la cabecera lo indica aunque la ventana esté cerrada", async () => {
    vi.mocked(getTeacherAssistant).mockResolvedValue(chat({ busy: true }))
    const page = await open()

    expect(assistantButton(page)!.querySelector('[role="status"]')).not.toBeNull()
    page.unmount()
  })

  it.each([
    ["en revisión", { state: "en_revision" }],
    ["aprobado", { state: "aprobado" }],
    ["sin poder editarse", { editable: false, edit_block_reason: "El proceso de sílabos está en pausa" }],
    ["sin iniciar y bloqueado", { state: "sin_iniciar", iniciado_en: null, editable: false }],
  ] as Array<[string, Partial<SyllabusDetail>]>)("en un sílabo %s ni siquiera consulta el asistente", async (_name, overrides) => {
    const page = await open(syllabus(overrides))

    expect(getTeacherAssistant).not.toHaveBeenCalled()
    expect(assistantButton(page)).toBeUndefined()
    page.unmount()
  })

  it("en un sílabo sin iniciar consulta solo después de prepararlo", async () => {
    const preparing = deferred<{ message: string; syllabus: SyllabusDetail }>()
    vi.mocked(startTeacherSyllabus).mockReturnValue(preparing.promise)
    const page = await open(syllabus({ state: "sin_iniciar", iniciado_en: null }))

    expect(getTeacherAssistant).not.toHaveBeenCalled()
    preparing.resolve({ message: "Sílabo preparado", syllabus: syllabus({ state: "sin_iniciar" }) })
    await settle()

    expect(getTeacherAssistant).toHaveBeenCalledWith("syllabus-1")
    expect(lastCall(vi.mocked(getTeacherAssistant))).toBeGreaterThan(lastCall(vi.mocked(startTeacherSyllabus)))
    expect(assistantButton(page)).toBeDefined()
    page.unmount()
  })

  it("si la consulta de disponibilidad falla, la pantalla sigue igual y sin errores", async () => {
    vi.mocked(getTeacherAssistant).mockRejectedValue(new ApiError("This action is unauthorized", 403))
    const page = await open()

    expect(assistantButton(page)).toBeUndefined()
    expect(page.container.querySelector(".feedback.error")).toBeNull()
    expect(page.container.querySelector(".edit-blocked")).toBeNull()
    await editorShown("field-1")
    expect(locked("field-1")).toBe(false)
    page.unmount()
  })
})

describe("«Asistente IA» disponible: lo que la pantalla ya hacía sigue igual", () => {
  it("el autoguardado espera 700 ms, la vista previa guarda antes y «Enviar» pide confirmación y envía con la versión vigente", async () => {
    vi.mocked(saveTeacherAnswer).mockReset().mockResolvedValueOnce(saved(3)).mockResolvedValueOnce(saved(4))
    vi.mocked(submitTeacherSyllabus).mockResolvedValue({ message: "Enviado", syllabus: syllabus({ state: "en_revision" }) })
    const page = await open()
    await editorShown("field-1")
    vi.useFakeTimers()
    await write("field-1", " uno")
    await advance(699)
    expect(saveTeacherAnswer).not.toHaveBeenCalled()
    await advance(1)
    expect(saveTeacherAnswer).toHaveBeenCalledTimes(1)
    await write("field-1", " dos")
    await click(pageButton(page, "Vista previa")!)
    expect(vi.mocked(saveTeacherAnswer).mock.calls.map((call) => [call[2], textOf(call[3])])).toEqual([[2, "Texto de field-1 uno"], [3, "Texto de field-1 uno dos"]])
    expect(page.container.querySelector('[aria-label="Vista previa del sílabo"]')).not.toBeNull()
    vi.useRealTimers()

    await click(pageButton(page, "Vista previa")!)
    await click(pageButton(page, "Enviar")!)
    expect(submitTeacherSyllabus).not.toHaveBeenCalled()
    await click([...document.body.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find((button) => button.textContent?.trim() === "Enviar")!)

    expect(submitTeacherSyllabus).toHaveBeenCalledWith("syllabus-1", 4, expect.any(String), null, null)
    expect(assistantButton(page)).toBeUndefined()
    expect(sendTeacherAssistantMessage).not.toHaveBeenCalled()
    page.unmount()
  })
})

describe("«Asistente IA»: el panel y los pedidos", () => {
  it.each([
    ["sin conversación", false],
    ["con conversación", true],
  ])("el panel queda limpio %s: sin línea de aviso, listas ni explicaciones", async (_case, talking) => {
    if (talking) vi.mocked(getTeacherAssistant).mockResolvedValue(answered())
    const page = await open()
    await openPanel(page)

    const text = panel()!.textContent!
    for (const extra of ["puede equivocarse", "datos personales", "DeepSeek", "Qué se envía", "Se envía a", "No se envía", "Le propone textos", "discapacidad", "En qué se basa"]) {
      expect(text, extra).not.toContain(extra)
    }
    page.unmount()
  })

  it("se abre en una ventana a la derecha que achica el sílabo, sin oscurecerlo ni bloquearlo", async () => {
    const page = await open()
    await editorShown("field-1")
    await openPanel(page)

    expect(panel()!.className.split(" ")).toEqual(expect.arrayContaining(["fixed", "inset-0", "xl:static", "xl:w-(--layout-assistant-width)"]))
    expect(panel()).toHaveAttribute("data-assistant-window")
    expect(panel()!.querySelector("h2")?.textContent).toBe("Asistente IA")
    expect(document.body.querySelector('[role="dialog"], [data-slot="sheet-overlay"]')).toBeNull()
    expect(page.container.closest("[aria-hidden='true'], [inert]")).toBeNull()
    expect(document.body.style.pointerEvents).toBe("")
    vi.useFakeTimers()
    await write("field-1", " a la vez")
    await advance(700)
    expect(textOf(vi.mocked(saveTeacherAnswer).mock.calls[0]![3])).toBe("Texto de field-1 a la vez")
    expect(panel()).not.toBeNull()
    page.unmount()
  })

  it("el botón de la cabecera abre y cierra la ventana; «Cerrar» la cierra y devuelve el foco al botón", async () => {
    const page = await open()
    const button = assistantButton(page)!
    expect(button.getAttribute("aria-expanded")).toBe("false")
    expect(button.hasAttribute("aria-haspopup")).toBe(false)

    await openPanel(page)
    expect(button.getAttribute("aria-expanded")).toBe("true")
    expect(button.getAttribute("aria-controls")).toBe(panel()!.id)
    expect(button.textContent).toBe("Asistente IA")

    await click(button)
    expect(panel()).toBeNull()
    expect(button.getAttribute("aria-expanded")).toBe("false")
    expect(button.hasAttribute("aria-controls")).toBe(false)

    await openPanel(page)
    await click(panelButton("Cerrar")!)
    expect(panel()).toBeNull()
    expect(document.activeElement).toBe(button)
    page.unmount()
  })

  it("al abrir el panel el foco entra en él; con Escape vuelve al botón y lo escrito sin enviar se conserva", async () => {
    const page = await open()
    await openPanel(page)
    expect(panel()!.contains(document.activeElement)).toBe(true)
    compose("Borrador del pedido")
    await click(assistantButton(page)!)
    await openPanel(page)
    expect(composer().value).toBe("Borrador del pedido")

    fireEvent.keyDown(document.body, { key: "Escape" })
    await settle()
    expect(panel()).not.toBeNull()
    fireEvent.keyDown(composer(), { key: "Escape" })
    await settle()
    expect(panel()).toBeNull()
    expect(document.activeElement).toBe(assistantButton(page))
    page.unmount()
  })

  it("ofrece a lo más tres sugerencias de la etapa 1; elegir una la escribe sin enviarla", async () => {
    const page = await open()
    await openPanel(page)

    const suggestions = [...panel()!.querySelectorAll<HTMLButtonElement>("[data-suggestions] button")]
    expect(suggestions.length).toBeGreaterThan(0)
    expect(suggestions.length).toBeLessThanOrEqual(3)
    for (const suggestion of suggestions) {
      expect(suggestion.textContent).not.toMatch(/internet|bibliotec|bibliograf|libro|tabla|enlace|semana/i)
      expect(suggestion.querySelector("svg")).not.toBeNull()
    }
    await click(suggestions[0]!)

    expect(composer().value).toBe(suggestions[0]!.textContent)
    expect(document.activeElement).toBe(composer())
    expect(sendTeacherAssistantMessage).not.toHaveBeenCalled()
    page.unmount()
  })

  it("si le devolvieron el sílabo, la primera sugerencia es preguntar qué le pidieron corregir", async () => {
    const correction = { stage: "coordinacion" as const, comment: "Revise la ortografía.", commented_at: "2026-11-26T10:00:00Z", commented_by: "Coordinadora", revision_number: 1 }
    const suggested = async (overrides: Partial<SyllabusDetail>): Promise<Array<string | null>> => {
      const page = await open(syllabus(overrides))
      await openPanel(page)
      const texts = [...panel()!.querySelectorAll("[data-suggestions] button")].map((button) => button.textContent)
      page.unmount()
      return texts
    }

    const returned = await suggested({ state: "correccion_solicitada", review_comments: [correction] })
    expect(returned).toHaveLength(3)
    expect(returned[0]).toBe("¿Qué me pidieron corregir?")
    expect(await suggested({ state: "borrador", review_comments: [correction] })).not.toContain("¿Qué me pidieron corregir?")
  })

  it("enviar vacío marca el campo con su mensaje y le pone el foco, sin pedir nada ni desactivar el botón", async () => {
    const page = await open()
    await openPanel(page)
    expect(panelButton("Enviar")!.disabled).toBe(false)

    await submitMessage()

    expect(panel()!.textContent).toContain("El campo pedido es obligatorio")
    expect(composer().getAttribute("aria-invalid")).toBe("true")
    expect(document.activeElement).toBe(composer())
    expect(panelButton("Enviar")!.disabled).toBe(false)
    expect(sendTeacherAssistantMessage).not.toHaveBeenCalled()
    page.unmount()
  })

  it("guarda lo pendiente, envía el pedido y consulta cada 2,5 s hasta recibir la respuesta", async () => {
    const page = await open()
    await openPanel(page)
    await write("field-1", " nuevo")
    vi.useFakeTimers()
    const waiting = chat({ busy: true, messages: [question, answer({ status: "pendiente", content: "" })] })
    vi.mocked(getTeacherAssistant).mockReset().mockResolvedValueOnce(waiting).mockResolvedValueOnce(waiting).mockResolvedValue(answered())

    compose("  Deme ideas  ")
    await submitMessage()

    expect(sendTeacherAssistantMessage).toHaveBeenCalledWith("syllabus-1", "Deme ideas", expect.stringMatching(UUID))
    expect(saveTeacherAnswer).toHaveBeenCalledTimes(1)
    expect(textOf(vi.mocked(saveTeacherAnswer).mock.calls[0]![3])).toBe("Texto de field-1 nuevo")
    expect(lastCall(vi.mocked(saveTeacherAnswer))).toBeLessThan(lastCall(vi.mocked(sendTeacherAssistantMessage)))
    expect(composer().value).toBe("")
    expect(panel()!.textContent).toContain("Preparando la respuesta")
    expect(panel()!.textContent).not.toMatch(/pedidos? hoy/)
    expect(panel()!.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(true)

    const before = vi.mocked(getTeacherAssistant).mock.calls.length
    await advance(2500)
    expect(vi.mocked(getTeacherAssistant).mock.calls.length).toBe(before + 1)
    await advance(2500)
    expect(vi.mocked(getTeacherAssistant).mock.calls.length).toBe(before + 2)
    expect(panel()!.textContent).toContain("Revisé sus objetivos.")
    expect(panel()!.textContent).not.toContain("Preparando la respuesta")
    await advance(20_000)
    expect(vi.mocked(getTeacherAssistant).mock.calls.length).toBe(before + 2)
    expect(panelButton("Enviar")!.disabled).toBe(false)
    page.unmount()
  })

  it("Enter envía el pedido; con Mayús, al componer una letra o en una pantalla táctil baja de línea", async () => {
    const page = await open()
    await openPanel(page)
    compose("Deme ideas")

    const press = (init: object): boolean => fireEvent.keyDown(composer(), { key: "Enter", ...init })
    expect(press({ shiftKey: true })).toBe(true)
    expect(press({ isComposing: true })).toBe(true)
    const touch = vi.spyOn(window, "matchMedia").mockImplementation((query) => ({ matches: query === "(pointer: coarse)" }) as MediaQueryList)
    expect(press({})).toBe(true)
    touch.mockRestore()
    await settle(6)
    expect(sendTeacherAssistantMessage).not.toHaveBeenCalled()

    expect(press({})).toBe(false)
    await settle(6)
    expect(sendTeacherAssistantMessage).toHaveBeenCalledExactlyOnceWith("syllabus-1", "Deme ideas", expect.stringMatching(UUID))
    expect(composer().value).toBe("")
    page.unmount()
  })

  it("mientras espera la respuesta, Enter no envía otro pedido ni borra lo escrito", async () => {
    vi.mocked(getTeacherAssistant).mockResolvedValue(chat({ busy: true, messages: [question, answer({ status: "pendiente", content: "" })] }))
    const page = await open()
    await openPanel(page)
    compose("Otra cosa")
    fireEvent.keyDown(composer(), { key: "Enter" })
    await settle(6)

    expect(sendTeacherAssistantMessage).not.toHaveBeenCalled()
    expect(composer().value).toBe("Otra cosa")
    page.unmount()
  })

  it("si no se pudo guardar lo pendiente, no envía el pedido, lo dice y conserva lo escrito", async () => {
    const page = await open()
    await openPanel(page)
    await write("field-1", " nuevo")
    vi.mocked(saveTeacherAnswer).mockRejectedValue(new Error("sin red"))

    compose("Deme ideas")
    await submitMessage()

    expect(saveTeacherAnswer).toHaveBeenCalled()
    expect(sendTeacherAssistantMessage).not.toHaveBeenCalled()
    expect(panel()!.textContent).toContain("No se pudo guardar tu último cambio, así que leería una versión anterior. Revisa tu conexión e inténtalo de nuevo")
    expect(composer().value).toBe("Deme ideas")
    page.unmount()
  })

  it("sin conexión lo dice enseguida y conserva lo escrito, en vez de quedarse esperando", async () => {
    const page = await open()
    await openPanel(page)
    vi.mocked(sendTeacherAssistantMessage).mockRejectedValue(new TypeError("Failed to fetch"))
    onlineManager.setOnline(false)
    try {
      compose("Deme ideas")
      await submitMessage()

      expect(panel()!.textContent).toContain("No se pudo enviar el pedido. Revisa tu conexión e inténtalo de nuevo")
      expect(composer().value).toBe("Deme ideas")
    } finally {
      onlineManager.setOnline(true)
      page.unmount()
    }
  })

  it("mientras prepara la respuesta muestra lo que ya consultó y cuántos segundos lleva; al llegar, queda plegado en una línea", async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-11-27T10:00:12Z"))
    const steps = [{ tool: "leer_campos", ok: true, detail: ["Objetivos"] }, { tool: "leer_malla", ok: true, detail: [] }]
    const working = answer({ status: "en_ejecucion", content: "", created_at: "2026-11-27T10:00:05Z", steps })
    vi.mocked(getTeacherAssistant).mockResolvedValue(chat({ busy: true, messages: [question, working] }))
    const page = await open()
    await openPanel(page)

    const line = (): HTMLElement => panel()!.querySelector<HTMLElement>("[data-answer-steps] button")!
    const shown = (): Array<string | null> => [...panel()!.querySelectorAll("[data-answer-steps] li")].map((item) => item.textContent)
    expect(shown()).toEqual(["Leo lo que escribiste en el sílaboObjetivos", "Reviso la malla"])
    expect(line().textContent).toBe("Preparando la respuesta7 s")
    vi.mocked(getTeacherAssistant).mockResolvedValue(answered({ steps }))
    await advance(3000)

    expect(line().textContent).toBe("Consulto el sílabo y la malla")
    expect(shown()).toEqual([])
    expect(panel()!.textContent).toContain("Revisé sus objetivos.")
    await click(line())
    expect(shown()).toHaveLength(2)
    page.unmount()
  })

  const face = (): string | null => document.querySelector('[data-robot-avatar]')?.getAttribute("data-emotion") ?? null

  it.each([
    ["contento cuando la respuesta llega bien", answer(), "happy"],
    ["confundido cuando la respuesta falla", answer({ status: "fallido", content: "", error: "No respondió" }), "confused"],
  ] as const)("el avatar se pone %s", async (_name, finished, emotion) => {
    const waiting = chat({ busy: true, messages: [question, answer({ status: "pendiente", content: "" })] })
    vi.useFakeTimers()
    vi.mocked(getTeacherAssistant).mockResolvedValueOnce(waiting).mockResolvedValueOnce(waiting).mockResolvedValue(chat({ messages: [question, finished] }))
    const page = await open()
    await openPanel(page)
    expect(face()).toBe("neutral")

    await advance(2500)

    expect(face()).toBe(emotion)
    page.unmount()
  })

  it("las respuestas que ya estaban al abrir no cambian la cara del avatar", async () => {
    vi.mocked(getTeacherAssistant).mockResolvedValue(answered())
    const page = await open()
    await openPanel(page)

    expect(face()).toBe("neutral")
    page.unmount()
  })

  it("si mientras espera el servidor deja de permitir el asistente, deja de consultar y lo dice", async () => {
    const waiting = chat({ busy: true, messages: [question, answer({ status: "pendiente", content: "" })] })
    vi.useFakeTimers()
    vi.mocked(getTeacherAssistant).mockResolvedValueOnce(waiting).mockResolvedValueOnce(waiting).mockRejectedValue(new ApiError("This action is unauthorized", 403))
    const page = await open()
    await openPanel(page)
    expect(panel()!.textContent).toContain("Preparando la respuesta")
    await advance(2500)
    const calls = vi.mocked(getTeacherAssistant).mock.calls.length
    await advance(60_000)

    expect(vi.mocked(getTeacherAssistant).mock.calls.length).toBe(calls)
    expect(panel()!.textContent).toContain("No estoy disponible por ahora")
    expect(panel()!.textContent).not.toContain("Preparando la respuesta")
    expect(page.container.querySelector(".edit-blocked")).toBeNull()
    expect(assistantButton(page)!.getAttribute("aria-expanded")).toBe("true")
    await click(assistantButton(page)!)
    expect(panel()).toBeNull()
    expect(assistantButton(page)).toBeUndefined()
    page.unmount()
  })

  it("una respuesta fallida se intenta de nuevo con el mismo pedido y una clave nueva cada vez", async () => {
    vi.mocked(getTeacherAssistant).mockResolvedValue(chat({ messages: [question, answer({ status: "fallido", content: "", error: "El asistente está ocupado. Inténtelo en unos minutos." })] }))
    const page = await open()
    await openPanel(page)
    compose("Lo que estoy escribiendo")

    expect(panel()!.textContent).toContain("El asistente está ocupado. Inténtelo en unos minutos")
    await click(panelButton("Intentar de nuevo")!)
    await settle()
    await click(panelButton("Intentar de nuevo")!)
    await settle()

    const calls = vi.mocked(sendTeacherAssistantMessage).mock.calls
    expect(calls.map((call) => call.slice(0, 2))).toEqual([["syllabus-1", "Deme ideas"], ["syllabus-1", "Deme ideas"]])
    expect(calls[0]![2]).toMatch(UUID)
    expect(calls[1]![2]).toMatch(UUID)
    expect(calls[1]![2]).not.toBe(calls[0]![2])
    expect(composer().value).toBe("Lo que estoy escribiendo")
    page.unmount()
  })

  it("solo la última respuesta fallida ofrece intentar de nuevo", async () => {
    const failed = answer({ id: "a-0", status: "fallido", content: "", error: "No respondió" })
    vi.mocked(getTeacherAssistant).mockResolvedValue(chat({ messages: [question, failed, { ...question, id: "q-2" }, answer()] }))
    const page = await open()
    await openPanel(page)

    expect(panel()!.textContent).toContain("No respondió")
    expect(panelButton("Intentar de nuevo")).toBeUndefined()
    page.unmount()
  })

  it("no hay límite de pedidos: no cuenta los que quedan y siempre deja pedir", async () => {
    vi.mocked(getTeacherAssistant).mockResolvedValue(chat({ messages: [question, answer({ status: "fallido", content: "", error: "No respondió" })] }))
    const page = await open()
    await openPanel(page)

    expect(panel()!.textContent).not.toMatch(/pedidos? hoy|límite/)
    expect(panel()!.querySelector("textarea")).not.toBeNull()
    expect(panelButton("Enviar")).toBeDefined()
    expect(panelButton("Intentar de nuevo")).toBeDefined()
    page.unmount()
  })

  it.each([
    ["un pedido abierto", new ApiError("Datos no válidos", 422, { busy: ["Espera a que termine la respuesta anterior."] }), "Espera a que termine la respuesta anterior"],
    ["el proveedor", new ApiError("No estoy disponible por ahora. Puedes seguir editando tu sílabo.", 503), "Puedes seguir editando tu sílabo"],
    ["la red", new TypeError("Failed to fetch"), "No se pudo enviar el pedido"],
  ])("si el envío falla por %s, dice por qué, conserva lo escrito y el siguiente intento usa otra clave", async (_name, failure, shown) => {
    vi.mocked(sendTeacherAssistantMessage).mockRejectedValue(failure)
    const page = await open()
    await openPanel(page)
    compose("Deme ideas")
    await submitMessage()

    expect(panel()!.querySelector('[role="alert"]')!.textContent).toContain(shown)
    expect(composer().value).toBe("Deme ideas")
    await submitMessage()
    const keys = vi.mocked(sendTeacherAssistantMessage).mock.calls.map((call) => call[2])
    expect(keys).toHaveLength(2)
    expect(keys[1]).not.toBe(keys[0])
    page.unmount()
  })

  it.each([
    ["un fallo interno", new ApiError("Server Error", 500), "No se pudo enviar el pedido"],
    ["un sílabo que ya no existe", new ApiError("No query results for model [Syllabus] syllabus-1", 404), "Recarga la página"],
  ])("ante %s no muestra el texto técnico del servidor al enviar", async (_name, failure, shown) => {
    vi.mocked(sendTeacherAssistantMessage).mockRejectedValue(failure)
    const page = await open()
    await openPanel(page)
    compose("Deme ideas")
    await submitMessage()

    expect(panel()!.querySelector('[role="alert"]')!.textContent).toContain(shown)
    expect(panel()!.textContent).not.toMatch(/Server Error|No query results/)
    page.unmount()
  })

  it("un pedido rechazado por su texto marca el campo", async () => {
    vi.mocked(sendTeacherAssistantMessage).mockRejectedValue(new ApiError("Datos no válidos", 422, { message: ["El campo pedido no debe ser mayor que 4000 caracteres."] }))
    const page = await open()
    await openPanel(page)
    compose("Deme ideas")
    await submitMessage()

    expect(composer().getAttribute("aria-invalid")).toBe("true")
    expect(panel()!.textContent).toContain("no debe ser mayor que 4000 caracteres")
    page.unmount()
  })

  it("si el interruptor se apaga con el panel abierto, lo dice y quita el botón", async () => {
    vi.mocked(sendTeacherAssistantMessage).mockRejectedValue(new ApiError("Datos no válidos", 422, { assistant: ["No estoy disponible por ahora."] }))
    const page = await open()
    await openPanel(page)
    vi.mocked(getTeacherAssistant).mockResolvedValue({ available: false })
    compose("Deme ideas")
    await submitMessage()

    expect(panel()!.textContent).toContain("No estoy disponible por ahora")
    expect(panel()!.querySelector("textarea")).toBeNull()
    await click(assistantButton(page)!)
    expect(panel()).toBeNull()
    expect(assistantButton(page)).toBeUndefined()
    page.unmount()
  })

  it("si el servidor ya no permite editar al enviar, cierra el panel y el sílabo dice por qué", async () => {
    vi.mocked(sendTeacherAssistantMessage).mockRejectedValue(new ApiError("This action is unauthorized", 403))
    const page = await open()
    await openPanel(page)
    compose("Deme ideas")
    await submitMessage()

    expect(panel()).toBeNull()
    expect(page.container.querySelector(".edit-blocked")!.textContent).toContain("El proceso de sílabos está en pausa")
    expect(assistantButton(page)).toBeUndefined()
    page.unmount()
  })
})

describe("«Asistente IA»: mensajes", () => {
  it("los mensajes dicen «Yo» y «Asistente IA», y la respuesta va en un recuadro azul como el de «Yo»", async () => {
    vi.mocked(getTeacherAssistant).mockResolvedValue(answered())
    const page = await open()
    await openPanel(page)

    const labels = [...panel()!.querySelectorAll("[data-slot=bubble-content] > p:first-child")].map((label) => label.textContent)
    expect(labels).toEqual(["Yo", "Asistente IA"])
    expect(panel()!.textContent).not.toContain("Usted")
    expect([...panel()!.querySelectorAll("[data-slot=bubble]")].map((bubble) => bubble.className.includes("var(--avatar-body)"))).toEqual([false, true])
    page.unmount()
  })
})

describe("«Asistente IA»: nuevo chat", () => {
  it("«Nuevo chat» cierra la conversación y el panel queda vacío, con las sugerencias", async () => {
    vi.mocked(getTeacherAssistant).mockResolvedValue(answered())
    const page = await open()
    await openPanel(page)
    expect(panel()!.textContent).toContain("Revisé sus objetivos.")
    vi.mocked(getTeacherAssistant).mockResolvedValue(chat())

    const button = panelButton("Nuevo chat")!
    expect(button.querySelector("svg")).not.toBeNull()
    expect(button.textContent).toBe("")
    await click(button)
    await settle()

    expect(startNewTeacherAssistantChat).toHaveBeenCalledWith("syllabus-1")
    expect(panel()!.textContent).not.toContain("Revisé sus objetivos.")
    expect(panel()!.textContent).toContain("¿Con qué te ayudo?")
    expect(panelButton("Nuevo chat")!.disabled).toBe(true)
    page.unmount()
  })

  it("sin conversación o mientras prepara una respuesta, «Nuevo chat» está desactivado", async () => {
    const page = await open()
    await openPanel(page)
    expect(panelButton("Nuevo chat")!.disabled).toBe(true)
    page.unmount()

    vi.mocked(getTeacherAssistant).mockResolvedValue(chat({ busy: true, messages: [question, answer({ status: "pendiente", content: "" })] }))
    const waiting = await open()
    await openPanel(waiting)
    expect(panelButton("Nuevo chat")!.disabled).toBe(true)
    expect(startNewTeacherAssistantChat).not.toHaveBeenCalled()
    waiting.unmount()
  })

  it("si no se pudo empezar el chat nuevo, lo dice y conserva la conversación", async () => {
    vi.mocked(getTeacherAssistant).mockResolvedValue(answered())
    vi.mocked(startNewTeacherAssistantChat).mockRejectedValue(new ApiError("Datos no válidos", 422, { chat: ["Espera a que termine la respuesta anterior."] }))
    const page = await open()
    await openPanel(page)

    await click(panelButton("Nuevo chat")!)
    await settle()

    expect(panel()!.querySelector('[role="alert"]')!.textContent).toContain("Espera a que termine la respuesta anterior")
    expect(panel()!.textContent).toContain("Revisé sus objetivos.")
    page.unmount()
  })
})

describe("«Asistente IA»: las respuestas", () => {
  it("cada respuesta se lee como texto con sus listas, negritas y párrafos, para seleccionarlo y copiarlo, sin «Copiar» ni tarjetas", async () => {
    const content = [
      "Le sugiero estos textos.",
      "",
      "**Objetivos específicos**",
      "",
      "- Analizar los modelos de red",
      "- Diseñar una red local",
      "",
      "**Metodología**",
      "",
      "1. Aprendizaje basado en proyectos",
      "2. Estudio de casos",
      "",
      "<img src=x onerror=alert(1)> Fin.",
    ].join("\n")
    vi.mocked(getTeacherAssistant).mockResolvedValue(answered({ content }))
    const page = await open()
    await openPanel(page)

    const shown = panel()!
    expect([...shown.querySelectorAll("strong")].map((item) => item.textContent)).toEqual(["Objetivos específicos", "Metodología"])
    expect([...shown.querySelectorAll("ul > li")].map((item) => item.textContent)).toEqual(["Analizar los modelos de red", "Diseñar una red local"])
    expect([...shown.querySelectorAll("ol > li")].map((item) => item.textContent)).toEqual(["Aprendizaje basado en proyectos", "Estudio de casos"])
    expect(shown.textContent).toContain("<img src=x onerror=alert(1)> Fin.")
    expect(shown.querySelector("img")).toBeNull()
    expect(panelButton("Copiar")).toBeUndefined()
    expect(shown.querySelector("[data-proposal]")).toBeNull()
    page.unmount()
  })

  const sources: TeacherAssistantSource[] = [
    { n: 1, title: "Límites y continuidad", url: "https://scielo.org/limites", site: "scielo.org", summary: "Límites laterales y continuidad de funciones reales." },
    { n: 2, title: "Reglas de derivación", url: "https://www.redalyc.org/derivadas", site: "redalyc.org", summary: "Derivada de una suma, un producto y un cociente." },
  ]
  const results = (): HTMLElement | null => panel()!.querySelector<HTMLElement>("[data-search-results]")
  const conversation = (): HTMLElement => panel()!.querySelector<HTMLElement>("[data-slot=message-scroller]")!

  it("debajo de una respuesta con páginas, «2 páginas web» abre «Resultados de búsqueda» con número, sitio, título con enlace y resumen; «Volver al chat» regresa", async () => {
    vi.mocked(getTeacherAssistant).mockResolvedValue(answered({ content: "Revise los **límites** [1].", sources }))
    const page = await open()
    await openPanel(page)
    expect(results()).toBeNull()

    const opener = panelButton("2 páginas web")!
    expect(opener.querySelector("svg")).not.toBeNull()
    await click(opener)

    const shown = results()!
    const heading = shown.querySelector<HTMLElement>("h3")!
    expect(heading.textContent).toBe("Resultados de búsqueda")
    expect(document.activeElement).toBe(heading)
    expect(panelButton("Volver al chat", shown)!.querySelector("svg")).not.toBeNull()
    const items = [...shown.querySelectorAll("ol > li")]
    expect(items.map((item) => item.querySelector("[data-source-number]")!.textContent)).toEqual(["1", "2"])
    expect(items.map((item) => item.querySelector("[data-source-site]")!.textContent)).toEqual(["scielo.org", "redalyc.org"])
    const links = items.map((item) => item.querySelector("a")!)
    expect(links.map((link) => [link.firstChild!.textContent, link.getAttribute("href"), link.getAttribute("target"), link.getAttribute("rel")])).toEqual([
      ["Límites y continuidad", "https://scielo.org/limites", "_blank", "noopener noreferrer"],
      ["Reglas de derivación", "https://www.redalyc.org/derivadas", "_blank", "noopener noreferrer"],
    ])
    expect(links[0]!.classList).toContain("hover:underline")
    expect(links[0]!.classList).not.toContain("underline")
    expect(items.map((item) => item.querySelector(".line-clamp-3")!.textContent)).toEqual([sources[0]!.summary, sources[1]!.summary])
    expect(conversation().closest("[inert]")).not.toBeNull()
    expect(panel()!.querySelector("form")!.closest("[inert]")).toBe(conversation().closest("[inert]"))

    await click(panelButton("Volver al chat", shown)!)
    expect(results()).toBeNull()
    expect(conversation().closest("[inert]")).toBeNull()
    expect(document.activeElement).toBe(panelButton("2 páginas web"))
    page.unmount()
  })

  it("con una sola página dice «1 página web» y una respuesta sin páginas no lleva botón", async () => {
    vi.mocked(getTeacherAssistant).mockResolvedValue(
      chat({ messages: [question, answer({ content: "Uno [1]", sources: [sources[0]!] }), { ...question, id: "q-2" }, answer({ id: "a-2", content: "Sin páginas [1]" })] }),
    )
    const page = await open()
    await openPanel(page)

    expect(panelButtons("1 página web")).toHaveLength(1)
    expect([...panel()!.querySelectorAll("button")].filter((button) => button.textContent?.includes("web"))).toHaveLength(1)
    expect(panel()!.querySelectorAll("sup button")).toHaveLength(1)
    expect(panel()!.textContent).toContain("Sin páginas [1]")
    page.unmount()
  })

  it("cada [n] con página se ve como un número pequeño que abre los resultados; uno sin página queda como texto, y Escape vuelve al chat", async () => {
    vi.mocked(getTeacherAssistant).mockResolvedValue(answered({ content: "- Límites laterales [1]\n- Reglas [2]\n\nVea también [9].", sources }))
    const page = await open()
    await openPanel(page)

    const cites = [...panel()!.querySelectorAll<HTMLButtonElement>("sup > button")]
    expect(cites.map((cite) => [cite.textContent, cite.getAttribute("aria-label"), cite.type])).toEqual([
      ["1", "Página 1: scielo.org", "button"],
      ["2", "Página 2: redalyc.org", "button"],
    ])
    expect(panel()!.textContent).toContain("Vea también [9].")

    await click(cites[1]!)
    expect(document.activeElement).toBe(results()!.querySelector("h3"))

    fireEvent.keyDown(results()!, { key: "Escape" })
    await settle()
    expect(panel()).not.toBeNull()
    expect(results()).toBeNull()
    expect(document.activeElement).toBe(panelButton("2 páginas web"))

    await click(panel()!.querySelector("sup > button")!)
    expect(results()).not.toBeNull()
    await click(assistantButton(page)!)
    await openPanel(page)
    expect(results()).toBeNull()
    page.unmount()
  })

  it("al pasar el cursor sobre un número sale una tarjeta con el sitio, el título con enlace y el resumen de esa página", async () => {
    vi.mocked(getTeacherAssistant).mockResolvedValue(answered({ content: "- Límites laterales [1]\n- Reglas [2]", sources }))
    const page = await open()
    await openPanel(page)
    const card = (): HTMLElement | null => document.body.querySelector<HTMLElement>("[data-source-card]")
    expect(card()).toBeNull()

    fireEvent.pointerEnter(panel()!.querySelectorAll<HTMLButtonElement>("sup > button")[1]!, { pointerType: "mouse" })
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 400))
    })

    const shown = card()!
    expect(shown.querySelector("[data-source-site]")!.textContent).toBe("redalyc.org")
    const link = shown.querySelector("a")!
    expect([link.firstChild!.textContent, link.getAttribute("href"), link.getAttribute("target"), link.getAttribute("rel")]).toEqual([
      "Reglas de derivación",
      "https://www.redalyc.org/derivadas",
      "_blank",
      "noopener noreferrer",
    ])
    expect(shown.querySelector(".line-clamp-3")!.textContent).toBe(sources[1]!.summary)
    expect(results()).toBeNull()
    page.unmount()
  })
})
