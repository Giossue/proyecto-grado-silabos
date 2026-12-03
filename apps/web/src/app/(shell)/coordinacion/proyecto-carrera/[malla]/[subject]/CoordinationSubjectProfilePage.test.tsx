import { TEACHER_LOCKED_EMPTY } from "@silabos/shared/lib/responseKinds"
import { fireEvent } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getScheduledSubjects, getSubjectProfile, getSubjectProfilePreview, saveSubjectProfile, type ScheduledSubjects, type SubjectProfile } from "@/api/career-academics"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { trackNavigation } from "@/lib/goBack"
import { navigation } from "@/test/nextNavigation"
import { NotFoundBoundary } from "@/test/notFoundBoundary"
import { flush, renderWithProviders } from "@/test/render"
import { ApiError } from "@/api/client"
import { toast } from "@/lib/toast"
import CoordinationSubjectProfilePage from "./CoordinationSubjectProfilePage"

const route = vi.hoisted(() => ({ params: { malla: "SW-9", subject: "M-2" } as Record<string, string> }))

vi.mock("next/navigation", async () => ({ ...(await import("@/test/nextNavigation")), useParams: () => route.params }))
vi.mock("@/api/career-academics", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/career-academics")>()),
  getScheduledSubjects: vi.fn(),
  getSubjectProfile: vi.fn(),
  getSubjectProfilePreview: vi.fn(),
  saveSubjectProfile: vi.fn(),
}))
vi.mock("@/components/ui/select", async () => (await import("@/components/domain/academic/curriculum/curriculumTestUtils")).selectStub)
vi.mock("@/lib/toast", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/components/domain/syllabus/FreeTextEditor", () => ({
  FreeTextEditor: ({ id, label, value, disabled, spaces, onValueChange }: { id: string; label: string; value?: unknown; disabled?: boolean; spaces?: boolean; onValueChange: (value: unknown) => void }) => (
    <button
      type="button"
      data-id={id}
      data-document={JSON.stringify(value ?? null)}
      data-spaces={String(Boolean(spaces))}
      disabled={disabled}
      onClick={() => onValueChange({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Nuevo" }] }] })}
    >
      {label}
    </button>
  ),
}))
vi.mock("@/components/domain/ProcessLockAlert", () => ({ ProcessLockAlert: ({ message, hideAction }: { message?: string; hideAction?: boolean }) => <div data-testid="process-lock" data-action={hideAction ? "no" : "yes"}>{message}</div> }))
vi.mock("@/components/domain/syllabus/SyllabusDocumentPreview", () => ({ SyllabusDocumentPreview: () => <div data-preview /> }))

const subject = (id: string, nombre: string, ciclo: number, extra: Record<string, unknown> = {}) => ({ id, codigo_asignatura: id.replace("m", "M-"), malla_code: "SW-9", nombre, ciclo, ...extra })
const blank: DocumentNode = { type: "doc", content: [{ type: "paragraph" }] }
const written: DocumentNode = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Texto de la carrera" }] }] }
const scheduled = (lock: string | null = null) =>
  ({
    career: { lock_reason: lock, lock: lock ? { label: "Edición bloqueada", reason: lock } : null },
    options: { activeSubjects: [subject("m2", "Matemática Discreta", 1)] },
  }) as unknown as ScheduledSubjects
const profile = (extra: Partial<SubjectProfile> = {}): SubjectProfile => ({
  fields: [
    { id: "f1", key: "descripcion", label: "Descripción de la asignatura", section: "Descripción", quien_llena: "carrera", content: blank, template: blank, position: 1 },
    { id: "f2", key: "metodologia", label: "Métodos", section: "Metodología", quien_llena: "carrera", content: blank, template: blank, position: 7 },
  ],
  values: { f1: written },
  complete: true,
  ...extra,
})
const mountPage = async () => {
  const view = renderWithProviders(<CoordinationSubjectProfilePage />)
  await flush()
  return view
}
const button = (text: string): HTMLButtonElement => [...document.querySelectorAll("button")].find((item) => item.textContent?.trim() === text)!
const subjectOption = (id: string): Element => document.querySelector(`[data-value="${id}"]`)!

describe("Página del proyecto de carrera de una materia", () => {
  beforeEach(() => {
    navigation.reset("/coordinacion/proyecto-carrera/SW-9/M-2")
    vi.mocked(getScheduledSubjects).mockResolvedValue(scheduled())
    vi.mocked(getSubjectProfile).mockResolvedValue(profile())
    vi.mocked(saveSubjectProfile).mockReset()
  })

  it("cambia de materia solo con el selector, que las ordena por ciclo y deja fuera las que no generan sílabo", async () => {
    vi.mocked(getScheduledSubjects).mockResolvedValue({
      ...scheduled(),
      options: {
        activeSubjects: [
          subject("m3", "Estructuras de Datos", 2),
          subject("m1", "Álgebra", 1),
          subject("m4", "Prácticas", 1, { generates_syllabus: false }),
          subject("m2", "Matemática Discreta", 1),
        ],
      },
    } as unknown as ScheduledSubjects)
    await mountPage()

    expect([...document.querySelectorAll("[data-value]")].map((option) => option.textContent)).toEqual(["Álgebra", "Matemática Discreta", "Estructuras de Datos"])
    expect(document.querySelector('[aria-label="Materia anterior"]')).toBeNull()
    expect(document.querySelector('[aria-label="Materia siguiente"]')).toBeNull()
    fireEvent.click(subjectOption("m3"))
    await flush()
    expect(navigation.push).toHaveBeenLastCalledWith("/coordinacion/proyecto-carrera/sw-9/m-3")
    expect(navigation.push).toHaveBeenCalledTimes(1)
  })

  it("pone el selector de materia a la izquierda, sobre las secciones, también en la vista previa", async () => {
    vi.mocked(getScheduledSubjects).mockResolvedValue({
      ...scheduled(),
      options: { activeSubjects: [subject("m2", "Matemática Discreta", 1), subject("m3", "Estructuras de Datos", 2)] },
    } as unknown as ScheduledSubjects)
    vi.mocked(getSubjectProfilePreview).mockResolvedValue({ presentation: {}, sections: [] } as never)
    await mountPage()
    const selector = (): Element => document.querySelector("[data-select]")!
    const tabList = document.querySelector('[role="tablist"]')!

    expect(document.querySelector('[data-tour="page-header"]')!.contains(selector())).toBe(false)
    expect(selector().compareDocumentPosition(tabList) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    fireEvent.click(button("Vista previa"))
    await flush()
    expect(selector()).not.toBeNull()
    expect(selector().closest(".hidden")).toBeNull()
    expect(tabList.closest(".hidden")).not.toBeNull()
    expect(document.querySelector("fieldset")!.closest(".hidden")).not.toBeNull()
  })

  it("muestra las secciones a la izquierda, el editor de texto a la derecha y guarda lo escrito", async () => {
    vi.mocked(saveSubjectProfile).mockResolvedValue(profile({ values: { f1: written, f2: written } }))
    await mountPage()

    expect(getSubjectProfile).toHaveBeenCalledWith("m2")
    expect(document.body.textContent).toContain("Proyecto de carrera de Matemática Discreta")
    expect([...document.querySelectorAll('[role="tab"]')].map((tab) => tab.textContent)).toEqual(["Descripción", "Metodología"])
    expect(document.querySelector('[data-id="ficha-f1"]')).toHaveAttribute("data-spaces", "false")
    expect(button("Guardar información")).toBeDisabled()
    expect(button("Guardar información").querySelector("svg")).not.toBeNull()

    fireEvent.mouseDown(document.querySelectorAll('[role="tab"]')[1]!, { button: 0 })
    await flush()
    fireEvent.click(document.querySelector('[data-id="ficha-f2"]')!)
    await flush()
    expect(button("Guardar información")).toBeEnabled()
    fireEvent.click(button("Guardar información"))
    await flush()

    expect(saveSubjectProfile).toHaveBeenCalledWith("m2", { f1: written, f2: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Nuevo" }] }] } })
    expect(button("Guardar información")).toBeDisabled()
  })

  it("la pestaña abierta apunta a los campos que se ven y las demás no apuntan a nada", async () => {
    await mountPage()

    const tabs = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[role="tab"]')]
    const controlled = (): HTMLElement | null => document.getElementById(tabs()[0]!.getAttribute("aria-controls") ?? "")
    expect(controlled()).not.toBeNull()
    expect(controlled()!.contains(document.querySelector('[data-id="ficha-f1"]'))).toBe(true)
    expect(controlled()).toHaveAttribute("aria-labelledby", tabs()[0]!.id)
    expect(tabs()[1]).not.toHaveAttribute("aria-controls")

    fireEvent.mouseDown(tabs()[1]!, { button: 0 })
    await flush()
    expect(tabs()[0]).not.toHaveAttribute("aria-controls")
    const panel = document.getElementById(tabs()[1]!.getAttribute("aria-controls") ?? "")
    expect(panel!.contains(document.querySelector('[data-id="ficha-f2"]'))).toBe(true)
    expect(panel).toHaveAttribute("aria-labelledby", tabs()[1]!.id)
  })

  it("abre un campo Editable con texto como un solo editor con todo su contenido y guarda el texto editado", async () => {
    const ethics: DocumentNode = { type: "doc", content: [
      { type: "paragraph", content: [{ type: "text", text: "Se aplicará el código de ética de la universidad." }] },
      { type: "paragraph", content: [{ type: "text", text: "Respuesta: " }, { type: "response", attrs: { kind: "una", options: [{ const: "o1", title: "Sí" }], value: null, id: "acepta" } }] },
      { type: "paragraph" },
    ] }
    const edited: DocumentNode = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Nuevo" }] }] }
    vi.mocked(getSubjectProfile).mockResolvedValue(profile({
      fields: [{ id: "f3", key: "conducta_etica", label: "Conducta y comportamiento ético", section: "Ética", quien_llena: "carrera", content: ethics, template: ethics, position: 1 }],
      values: {},
    }))
    vi.mocked(saveSubjectProfile).mockResolvedValue(profile({ fields: [], values: {} }))
    await mountPage()

    const editors = document.querySelectorAll('[data-id="ficha-f3"]')
    expect(editors).toHaveLength(1)
    expect(JSON.parse(editors[0]!.getAttribute("data-document")!)).toEqual(ethics)
    expect(editors[0]).toHaveAttribute("data-spaces", "false")
    expect(document.querySelector("fieldset textarea")).toBeNull()
    expect(document.querySelector("fieldset")!.textContent).not.toContain("Se aplicará el código de ética")

    fireEvent.click(editors[0]!)
    await flush()
    fireEvent.click(button("Guardar información"))
    await flush()

    expect(saveSubjectProfile).toHaveBeenCalledWith("m2", { f3: edited })
  })

  it("no marca campos «Sin definir»: un campo vacío queda para el docente", async () => {
    await mountPage()
    const tabs = (): string[] => [...document.querySelectorAll('[role="tab"]')].map((tab) => tab.textContent!)
    expect(tabs()).toEqual(["Descripción", "Metodología"])
    fireEvent.mouseDown(document.querySelectorAll('[role="tab"]')[1]!, { button: 0 })
    await flush()
    expect(document.body.textContent).not.toContain("Sin definir")
    expect(document.querySelector('[role="switch"]')).toHaveAttribute("aria-checked", "true")
  })

  it("«El docente puede editar» viene encendido; al apagarlo no hay opciones y se guarda la marca", async () => {
    vi.mocked(saveSubjectProfile).mockResolvedValue(profile())
    await mountPage()
    const toggle = document.querySelector<HTMLButtonElement>('[role="switch"]')!
    expect(document.querySelector(`label[for="${toggle.id}"]`)!.textContent).toBe("El docente puede editar")
    expect(document.body.textContent).toContain("Elegir una")

    fireEvent.click(toggle)
    await flush()
    expect(toggle).toHaveAttribute("aria-checked", "false")
    expect(document.body.textContent).not.toContain("Elegir una")
    fireEvent.click(button("Guardar información"))
    await flush()

    expect(saveSubjectProfile).toHaveBeenCalledWith("m2", { f1: { ...written, attrs: { teacherLocked: true } }, f2: blank })
  })

  it("apagado y sin texto marca el campo y no guarda, porque el docente no tendría nada que hacer", async () => {
    vi.mocked(getSubjectProfile).mockResolvedValue(profile({ values: {} }))
    await mountPage()
    fireEvent.click(document.querySelector<HTMLButtonElement>('[role="switch"]')!)
    await flush()
    expect(document.body.textContent).toContain("Falta el texto")
    fireEvent.click(button("Guardar información"))
    await flush()

    expect(saveSubjectProfile).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain(TEACHER_LOCKED_EMPTY)
  })

  it("al apagar «El docente puede editar» sobre texto de los docentes pide confirmación y solo guarda si se confirma", async () => {
    const loss = new ApiError("Este cambio quitará el texto propio del docente en 1 sílabo (1 docente)", 422, {
      purge_required: ["Este cambio quitará el texto propio del docente en 1 sílabo (1 docente): los campos que ya no puede editar mostrarán solo el texto de Coordinación."],
      purge_count: ["1"],
      purge_mode: ["texto_propio"],
    })
    vi.mocked(saveSubjectProfile).mockRejectedValueOnce(loss).mockResolvedValueOnce(profile())
    await mountPage()
    fireEvent.click(document.querySelector<HTMLButtonElement>('[role="switch"]')!)
    await flush()
    fireEvent.click(button("Guardar información"))
    await flush()

    const dialog = document.querySelector('[role="dialog"]')!
    expect(dialog.textContent).toContain("Este cambio quitará el texto propio del docente en 1 sílabo (1 docente)")
    expect(saveSubjectProfile).toHaveBeenCalledTimes(1)
    expect(toast.success).not.toHaveBeenCalled()

    fireEvent.click(button("Guardar y quitar el texto"))
    await flush()
    expect(saveSubjectProfile).toHaveBeenLastCalledWith("m2", { f1: { ...written, attrs: { teacherLocked: true } }, f2: blank }, true)
    expect(toast.success).toHaveBeenCalledWith("Proyecto de carrera guardado")
  })

  it("«Seguir editando» cierra el aviso sin guardar y conserva el cambio", async () => {
    vi.mocked(saveSubjectProfile).mockRejectedValueOnce(new ApiError("Pierde texto", 422, { purge_required: ["Pierde texto."], purge_mode: ["texto_propio"] }))
    await mountPage()
    fireEvent.click(document.querySelector<HTMLButtonElement>('[role="switch"]')!)
    await flush()
    fireEvent.click(button("Guardar información"))
    await flush()
    fireEvent.click(button("Seguir editando"))
    await flush()

    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(saveSubjectProfile).toHaveBeenCalledTimes(1)
    expect(document.querySelector('[role="switch"]')).toHaveAttribute("aria-checked", "false")
    expect(document.body.textContent).not.toContain("Pierde texto")
  })

  it("con «Elegir una» guarda las opciones que escribe Coordinación junto al texto", async () => {
    vi.mocked(saveSubjectProfile).mockResolvedValue(profile())
    await mountPage()
    fireEvent.click([...document.querySelectorAll('[role="radio"]')].find((item) => item.textContent === "Elegir una")!)
    await flush()
    expect(document.body.textContent).toContain("Faltan opciones")
    fireEvent.change(document.querySelector('input[aria-label="Opción 1"]')!, { target: { value: "Aula invertida" } })
    await flush()
    expect(document.body.textContent).not.toContain("Faltan opciones")
    fireEvent.click(button("Guardar información"))
    await flush()

    expect(saveSubjectProfile).toHaveBeenCalledWith("m2", { f1: { ...written, attrs: { teacherOptions: { kind: "una", options: ["Aula invertida"] } } }, f2: blank })
  })

  it.each([
    ["en pausa por Administración", "Administración pausó el proceso de sílabos. Podrá editar el proyecto de carrera cuando lo reanude.", "no"],
    ["finalizado", "El proyecto de carrera no se puede editar con el proceso de sílabos finalizado.", "no"],
  ])("con el proceso de sílabos %s queda de solo lectura con el motivo que da el servidor", async (_state, reason, action) => {
    vi.mocked(getSubjectProfile).mockResolvedValue(profile({ lock_reason: reason }))
    await mountPage()

    const banner = document.querySelector('[data-testid="process-lock"]')
    expect(banner?.textContent).toBe(reason)
    expect(banner?.getAttribute("data-action")).toBe(action)
    expect(document.querySelector("fieldset")).toBeDisabled()
    expect(button("Guardar información")).toBeDisabled()
  })

  it("sin bloqueo del servidor se edita aunque la malla esté bloqueada", async () => {
    vi.mocked(getScheduledSubjects).mockResolvedValue(scheduled("Proceso de sílabos en pausa"))
    vi.mocked(getSubjectProfile).mockResolvedValue(profile({ lock_reason: null }))
    await mountPage()

    expect(document.querySelector('[data-testid="process-lock"]')).toBeNull()
    expect(document.querySelector("fieldset")).not.toBeDisabled()
  })

  it("marca el campo con opciones para el docente sin escribir y abre la vista previa con su botón de icono y texto", async () => {
    const choice: DocumentNode = { ...written, attrs: { teacherOptions: { kind: "varias", options: [] } } }
    vi.mocked(getSubjectProfile).mockResolvedValue(profile({ values: { f1: choice } }))
    vi.mocked(getSubjectProfilePreview).mockResolvedValue({ presentation: {}, sections: [] } as never)
    await mountPage()

    expect(document.body.textContent).toContain("Faltan opciones")
    expect(button("Vista previa").querySelector("svg")).not.toBeNull()
    fireEvent.click(button("Vista previa"))
    await flush()
    expect(getSubjectProfilePreview).toHaveBeenCalledWith("m2")
    expect(document.querySelector("[data-preview]")).not.toBeNull()

    fireEvent.click(button("Volver a editar"))
    await flush()
    expect(document.querySelector("[data-preview]")).toBeNull()
    expect(button("Vista previa")).not.toBeUndefined()
  })

  it("mientras carga anticipa la pantalla: dos botones, sin descripción, el selector y un editor", async () => {
    vi.mocked(getSubjectProfile).mockImplementation(() => new Promise(() => undefined))
    await mountPage()
    expect(document.querySelector('[data-skeleton="page-actions"]')!.children).toHaveLength(2)
    expect(document.querySelector('[data-skeleton="page-title"]')).not.toBeNull()
    expect(document.querySelector('[data-skeleton="page-description"]')).toBeNull()
    expect(document.querySelector('[data-skeleton="form-subject-select"]')).not.toBeNull()
    expect(document.querySelectorAll('[data-skeleton="form-editor"]')).toHaveLength(1)
  })

  it("el enlace de arriba vuelve a la lista de materias de la misma malla", async () => {
    await mountPage()
    fireEvent.click([...document.querySelectorAll("button")].find((item) => item.textContent?.includes("Volver al proyecto de carrera"))!)
    await flush()
    expect(navigation.push).toHaveBeenCalledWith("/coordinacion/proyecto-carrera?malla=sw-9")
  })

  it("si venía de la lista vuelve atrás, con la malla que tenía elegida", async () => {
    trackNavigation("/coordinacion/proyecto-carrera/sw-9/m-2", "/coordinacion/proyecto-carrera?malla=sw-9")
    await mountPage()
    fireEvent.click([...document.querySelectorAll("button")].find((item) => item.textContent?.includes("Volver al proyecto de carrera"))!)
    await flush()

    expect(navigation.back).toHaveBeenCalledTimes(1)
    expect(navigation.push).not.toHaveBeenCalled()
    trackNavigation("/", null)
  })

  it("«Cambiar de materia» ofrece solo las materias de la misma malla", async () => {
    vi.mocked(getScheduledSubjects).mockResolvedValue({
      ...scheduled(),
      options: {
        activeSubjects: [
          subject("m2", "Matemática Discreta", 1),
          subject("m6", "Matemática de la malla anterior", 1, { malla_code: "SW-8" }),
          subject("m3", "Estructuras de Datos", 2),
        ],
      },
    } as unknown as ScheduledSubjects)
    await mountPage()

    expect([...document.querySelectorAll("[data-value]")].map((option) => option.textContent)).toEqual(["Matemática Discreta", "Estructuras de Datos"])
  })

  it("con cambios sin guardar pregunta antes de pasar a otra materia", async () => {
    vi.mocked(getScheduledSubjects).mockResolvedValue({
      ...scheduled(),
      options: { activeSubjects: [subject("m2", "Matemática Discreta", 1), subject("m3", "Estructuras de Datos", 2)] },
    } as unknown as ScheduledSubjects)
    await mountPage()
    fireEvent.click(document.querySelector('[data-id="ficha-f1"]')!)
    await flush()

    fireEvent.click(subjectOption("m3"))
    await flush()
    expect(navigation.push).not.toHaveBeenCalled()
    expect(document.body.textContent).toContain("Hay cambios sin guardar")

    fireEvent.click(button("Salir y descartar cambios"))
    await flush()
    expect(navigation.push).toHaveBeenLastCalledWith("/coordinacion/proyecto-carrera/sw-9/m-3")
  })

  it("distingue materias con el mismo código por el código de su malla", async () => {
    vi.mocked(getScheduledSubjects).mockResolvedValue({
      ...scheduled(),
      options: { activeSubjects: [subject("m5", "Cálculo anterior", 1, { codigo_asignatura: "M-2", malla_code: "SW-8" }), subject("m2", "Matemática Discreta", 1)] },
    } as unknown as ScheduledSubjects)
    await mountPage()

    expect(getSubjectProfile).toHaveBeenLastCalledWith("m2")
    expect(document.querySelector('[data-tour="page-header"]')!.textContent).toContain("Matemática Discreta")
  })

  it.each([
    { malla: "SW-9", subject: "NOPE" },
    { malla: "NOPE", subject: "M-2" },
    { malla: "SW-9", subject: "m2" },
  ])("con $malla/$subject muestra 404 y no abre ningún proyecto", async (params) => {
    const silent = vi.spyOn(console, "error").mockImplementation(() => undefined)
    route.params = params
    vi.mocked(getSubjectProfile).mockClear()
    renderWithProviders(<NotFoundBoundary><CoordinationSubjectProfilePage /></NotFoundBoundary>)
    await flush()

    expect(document.querySelector('[data-testid="not-found"]')).not.toBeNull()
    expect(getSubjectProfile).not.toHaveBeenCalled()
    route.params = { malla: "SW-9", subject: "M-2" }
    silent.mockRestore()
  })

  it("mientras busca la materia muestra el esqueleto, sin 404", async () => {
    vi.mocked(getScheduledSubjects).mockImplementation(() => new Promise(() => undefined))
    renderWithProviders(<NotFoundBoundary><CoordinationSubjectProfilePage /></NotFoundBoundary>)
    await flush()

    expect(document.querySelectorAll('[data-skeleton="form-editor"]')).toHaveLength(1)
    expect(document.querySelector('[data-testid="not-found"]')).toBeNull()
  })

  it.each([["teacherEdits"], ["teacherFills"]])("conserva la marca antigua «%s» al guardar, sin enviarla al editor", async (mark) => {
    const cell: DocumentNode = { type: "doc", content: [{ type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", content: [{ type: "paragraph" }] }] }] }] }
    const stored: DocumentNode = { ...cell, attrs: { [mark]: true } }
    vi.mocked(getSubjectProfile).mockResolvedValue(profile({ fields: [{ id: "f1", key: "carga", label: "Carga", section: "Carga", quien_llena: "carrera", content: cell, template: cell, position: 1 }], values: { f1: stored } }))
    vi.mocked(saveSubjectProfile).mockResolvedValue(profile({ values: {} }))
    await mountPage()
    expect(document.querySelector('[role="checkbox"]')).toBeNull()
    expect(document.querySelector('[data-id="ficha-f1"]')).toBeNull()
    expect(document.querySelector('table[aria-label="Carga"]')).not.toBeNull()
    expect(document.querySelector("#ficha-f1")!.getAttribute("role")).toBe("group")
    expect(document.body.textContent).not.toContain("Sin definir")
  })

  it("llena las tablas de la plantilla como formulario, fuera del editor, y guarda lo escrito en la celda", async () => {
    const cellOf = (type: string, text: string): DocumentNode => ({ type, attrs: { colspan: 1, rowspan: 1 }, content: [{ type: "paragraph", ...(text ? { content: [{ type: "text", text }] } : {}) }] })
    const grid: DocumentNode = { type: "doc", content: [
      { type: "paragraph", content: [{ type: "text", text: "Carga horaria" }] },
      { type: "table", content: [{ type: "tableRow", content: [cellOf("tableHeader", "Actividad")] }, { type: "tableRow", content: [cellOf("tableCell", "")] }] },
    ] }
    vi.mocked(getSubjectProfile).mockResolvedValue(profile({ fields: [{ id: "f1", key: "carga", label: "Carga", section: "Carga", quien_llena: "carrera", content: grid, template: grid, position: 1 }], values: {} }))
    vi.mocked(saveSubjectProfile).mockResolvedValue(profile({ values: {} }))
    await mountPage()

    expect(document.querySelector('[data-id="ficha-f1"]')!.getAttribute("data-document")).not.toContain("table")
    fireEvent.change(document.querySelector('textarea[aria-label="Actividad, fila 1"]')!, { target: { value: "Lectura" } })
    await flush()
    fireEvent.click(button("Guardar información"))
    await flush()

    const saved = vi.mocked(saveSubjectProfile).mock.calls.at(-1)![1] as Record<string, DocumentNode>
    expect(saved.f1!.content![0]).toEqual(grid.content![0])
    expect(saved.f1!.content![1]!.content![1]!.content![0]!.content).toEqual([{ type: "paragraph", content: [{ type: "text", text: "Lectura" }] }])
  })
})
