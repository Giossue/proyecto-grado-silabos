import { act, cleanup, fireEvent, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client"
import { approveReview, getReview, getReviewPdf, requestCorrection, resetSyllabus, type ReviewDetail } from "@/api/reviews"
import { getSession } from "@/api/session"
import { DIALOG_EXIT_MS } from "@/lib/dialogExit"
import { trackNavigation } from "@/lib/goBack"
import { toast } from "@/lib/toast"
import { makeTestP12 } from "@/lib/signature/testCertificate"
import CoordinationReviewDetailPage from "./CoordinationReviewDetailPage"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"
import { sidebarHidden } from "@/state/sidebarHidden"
import { confirmSignatureDialog, fillSignatureDialog } from "@/test/signatureDialog"

const route = vi.hoisted(() => ({ params: { revision: "revision-1" } as Record<string, string> }))

vi.mock("next/navigation", async () => ({ ...(await import("@/test/nextNavigation")), useParams: () => route.params }))
vi.mock("@/components/domain/RoleDeadlineBanner", () => ({ RoleDeadlineBanner: () => <div data-testid="role-deadline-banner" /> }))
vi.mock("@/api/session", () => ({ getSession: vi.fn() }))
vi.mock("@/components/domain/PdfJsViewer", () => ({
  PdfJsViewer: ({ title, fields = [], commented = new Set(), onOpenField }: { title: string; fields?: Array<{ id: string; label: string }>; commented?: ReadonlySet<string>; onOpenField?: (id: string) => void }) => (
    <div data-testid={onOpenField ? "review-pdf" : "pdf-viewer"} title={title}>
      {fields.map((field) => (
        <button key={field.id} type="button" data-review-field={field.id} data-commented={commented.has(field.id) || undefined} aria-label={field.label} onClick={() => onOpenField?.(field.id)} />
      ))}
    </div>
  ),
}))
vi.mock("@/api/reviews", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/reviews")>()),
  approveReview: vi.fn(),
  getReview: vi.fn(),
  getReviewPdf: vi.fn(),
  requestCorrection: vi.fn(),
  resetSyllabus: vi.fn(),
}))

const doc = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] })

const detail = (decisionsAllowed = true): ReviewDetail => ({
  syllabus: {
    id: "syllabus-1",
    subject: "Arquitectura de Software",
    code: "SW-601",
    period: "2026-2027",
    state: "en_revision",
    estado_visible: "en_coordinacion",
    responsable: "coordinacion",
    pendiente_de_mi: true,
    proceso_disponibilidad: "disponible",
    stage: "coordinacion",
    teachers: ["Docente Demo"],
  },
  my_stage: "coordinacion",
  can_decide: decisionsAllowed,
  signing_statement: decisionsAllowed ? "silabos-ueb|silabo:syllabus-1|accion:aprobacion_coordinacion|huella:abc" : null,
  signatures: [{ role: "docente", name: "Docente Demo", signed_at: "2026-09-16T10:00:00Z" }],
  presentation: {
    appearance: {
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
    },
    title: "PROGRAMA DE ASIGNATURA (SÍLABO)",
    logos: { institution: "/institution.png", faculty: "/faculty.png" },
  },
  revision: {
    id: "revision-1",
    number: 1,
    submitted_at: "2026-09-16T10:00:00Z",
    submitted_by: "Docente Demo",
    is_current: true,
    snapshot: {
      sections: [{
        key: "descripcion",
        title: "Descripción",
        fields: [
          { key: "objetivo", label: "Objetivo general", quien_llena: "docente", value: doc("Contenido enviado") },
          { key: "perfil", label: "Descripción", quien_llena: "coordinacion", value: doc("Contenido heredado") },
          { key: "unidades", label: "Planificación", quien_llena: "docente", value: { type: "doc", content: [{ type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", content: [{ type: "paragraph", content: [{ type: "text", text: "Semana 1: Introducción" }] }] }] }] }] } },
          { key: "identificacion", label: "", quien_llena: "institucional", value: doc("FACULTAD: Ciencias") },
          { key: "conducta", label: "Conducta ética", quien_llena: "institucional", value: doc("Texto institucional") },
        ],
      }],
    },
  },
  history: [{
    id: "revision-1",
    number: 1,
    submitted_at: "2026-09-16T10:00:00Z",
    submitted_by: "Docente Demo",
    approved_at: null,
  }],
  timeline: [{ kind: "enviado", at: "2026-09-16T10:00:00Z", revision_id: "revision-1", revision_number: 1, by: "Docente Demo", comment: null, previous_id: null }],
  correction_request: null,
  decisions_allowed: decisionsAllowed,
  convocation_closed: !decisionsAllowed,
  reset: { allowed: false },
}) as unknown as ReviewDetail

const commentable = (): ReviewDetail => {
  const base = detail()
  const [section] = base.revision.snapshot.sections
  const marked = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Código: " }, { type: "text", text: "SW-601", marks: [{ type: "origin", attrs: { source: "malla" } }] }] }] }
  const fields = section.fields.map((field) =>
    field.key === "objetivo" || field.key === "unidades" ? { ...field, commentable: true } : field.key === "identificacion" ? { ...field, quien_llena: "carrera", commentable: true, document: marked } : field,
  )
  return { ...base, revision: { ...base.revision, snapshot: { sections: [{ ...section, fields }] } } } as ReviewDetail
}
const secondRevision = (base: ReviewDetail = commentable()): ReviewDetail => ({
  ...base,
  revision: { ...base.revision, id: "revision-2", number: 2 },
  history: [...base.history, { id: "revision-2", number: 2, submitted_at: "2026-09-20T10:00:00Z", submitted_by: "Docente Demo", approved_at: null }],
}) as ReviewDetail
/** «Historial» vive dentro del menú «Más»: se abre el menú y se elige. */
const openHistory = async (): Promise<void> => {
  const more = document.querySelector<HTMLButtonElement>('header button[aria-label="Más"]')!
  await act(async () => {
    fireEvent.pointerDown(more, { button: 0, ctrlKey: false, pointerType: "mouse" })
  })
  fireEvent.click([...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((item) => item.textContent === "Historial")!)
  await flush()
}
const buttonNamed = (name: string): HTMLButtonElement | undefined => [...document.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent?.trim() === name)

const mountPage = async () => {
  const view = renderWithProviders(<CoordinationReviewDetailPage />)
  await flush()
  return view
}

const headerButton = (name: string): HTMLButtonElement | undefined =>
  [...document.querySelectorAll<HTMLButtonElement>("header button")].find((button) => button.textContent === name || button.getAttribute("aria-label") === name)
const type = (selector: string, value: string): void => {
  fireEvent.change(document.body.querySelector<HTMLInputElement | HTMLTextAreaElement>(selector)!, { target: { value } })
}
const openMore = async (): Promise<void> => {
  fireEvent.keyDown(headerButton("Más")!, { key: "Enter" })
  await flush()
}
const chooseRestart = async (): Promise<void> => {
  fireEvent.click([...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((item) => item.textContent?.includes("Reiniciar sílabo"))!)
  await flush()
}
const restartDialog = (): HTMLElement | null => document.querySelector<HTMLElement>('[role="dialog"]')
const restartDialogButton = (name: string): HTMLButtonElement =>
  [...restartDialog()!.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent?.trim() === name)!
const confirmRestart = async (): Promise<void> => {
  await chooseRestart()
  fireEvent.click(restartDialogButton("Reiniciar sílabo"))
  await flush()
}

const simulateExitAnimation = (): void => {
  const style = document.createElement("style")
  style.dataset.exit = ""
  style.textContent = '[data-state="closed"] { animation-name: exit; }'
  document.head.append(style)
}
const exit = async (): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, DIALOG_EXIT_MS))
  await flush()
}

const ISO_DATE = expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/)

describe("CoordinationReviewDetailPage", () => {
  beforeEach(() => {
    document.head.querySelectorAll("style[data-exit]").forEach((style) => style.remove())
    for (const mock of [approveReview, getReview, getReviewPdf, requestCorrection, resetSyllabus]) vi.mocked(mock).mockReset()
    vi.mocked(getReviewPdf).mockResolvedValue(new Blob(["%PDF-"], { type: "application/pdf" }))
    URL.createObjectURL = vi.fn(() => "blob:pdf")
    URL.revokeObjectURL = vi.fn()
    navigation.reset("/coordinacion/revision/cola/revision-1")
    vi.mocked(getSession).mockResolvedValue({
      user: { id: "coordinator-1", name: "Coordinación Demo", email: "coordinator@example.test", email_verified: true, can_edit_identity: false },
      active_role: { id: "role-1", code: "coordinador", career_id: "career-1", career_name: "Software" },
      available_roles: [],
    } as never)
  })
  afterEach(() => {
    trackNavigation("/", null)
    cleanup()
    document.body.innerHTML = ""
  })

  it("en pausa no repite el motivo junto al estado: lo explica la franja", async () => {
    vi.mocked(getReview).mockResolvedValue({ ...detail(false), convocation_closed: false, decision_block: "El proceso de sílabos de la carrera está en pausa: las revisiones se retoman cuando se reanude." })
    const { container } = await mountPage()

    expect(container.querySelector('[data-testid="role-deadline-banner"]')).toBeNull()
    expect(container.textContent).not.toContain("está en pausa")
    expect(container.textContent).not.toContain("Proceso de sílabos finalizado")
    expect(headerButton("Firmar y aprobar")).toBeUndefined()
    expect(headerButton("Aprobar")).toBeUndefined()
  })

  it("deja la revisión solo para consulta con el proceso de sílabos finalizado", async () => {
    vi.mocked(getReview).mockResolvedValue(detail(false))
    const { container } = await mountPage()

    const banner = [...container.querySelectorAll('[role="status"]')].find((item) => item.textContent?.includes("Proceso de sílabos finalizado"))
    expect(banner?.textContent).toContain("Este sílabo queda solo para consulta")
    expect(container.textContent).not.toContain("Proceso de sílabos finalizado · solo consulta")
    expect(container.textContent).not.toContain("Proceso de sílabos cerrado")
    expect(headerButton("Solicitar corrección")).toBeUndefined()
    expect(headerButton("Firmar y aprobar")).toBeUndefined()
  })

  it("un sílabo aprobado de un proceso finalizado no lleva el aviso: ya se ve que está aprobado", async () => {
    const approved = detail(false)
    vi.mocked(getReview).mockResolvedValue({ ...approved, syllabus: { ...approved.syllabus, state: "aprobado" } })
    const { container } = await mountPage()

    expect(container.textContent).not.toContain("Proceso de sílabos finalizado")
    expect(container.textContent).toContain("Volver al historial")
  })

  it("la cabecera dice dónde está el sílabo y a quién le toca, sin el docente ni el periodo", async () => {
    vi.mocked(getReview).mockResolvedValue(detail())
    const { container } = await mountPage()

    const header = container.querySelector("header")!
    expect([...header.querySelectorAll("p")].map((item) => item.textContent)).toEqual(["Estado:En coordinación· Pendiente de usted", expect.stringMatching(/^Enviado el .*2026.*:/)])
    expect(header.textContent).not.toContain("Docente Demo")
    expect(header.textContent).not.toContain("2026-2027")
  })

  it("bajo el título van el estado y, debajo, cuándo se envió (fecha y hora), no el paralelo ni la jornada que ya salen en el sílabo", async () => {
    const review = detail()
    vi.mocked(getReview).mockResolvedValue({ ...review, syllabus: { ...review.syllabus, parallels: ["A"], shift: "Matutina" } })
    const { container } = await mountPage()

    const header = container.querySelector("header")!
    expect([...header.querySelectorAll("p")].map((item) => item.textContent)).toEqual(["Estado:En coordinación· Pendiente de usted", expect.stringMatching(/^Enviado el .*2026.*:/)])
    expect(header.textContent).not.toContain("Matutina")
  })

  it("un sílabo aprobado con el proceso abierto no está en la cola: el enlace de arriba vuelve al seguimiento", async () => {
    trackNavigation("/coordinacion/revision/cola/revision-1", "/coordinacion/revision/seguimiento?q=algoritmos")
    const approved = detail()
    vi.mocked(getReview).mockResolvedValue({ ...approved, syllabus: { ...approved.syllabus, state: "aprobado", estado_visible: "aprobado" } })
    const { container } = await mountPage()

    expect(container.textContent).toContain("Volver al seguimiento")
    expect(container.textContent).not.toContain("Volver a la cola")
    cleanup()

    // Sin saber de dónde vino (un enlace directo), un aprobado tampoco manda a la cola.
    trackNavigation("/coordinacion/revision/cola/revision-1", null)
    const direct = await mountPage()
    expect(direct.container.textContent).toContain("Volver al seguimiento")
  })

  it("lo que sigue en revisión, llegando sin saber de dónde, vuelve a la cola", async () => {
    trackNavigation("/coordinacion/revision/cola/revision-1", null)
    vi.mocked(getReview).mockResolvedValue(detail())
    const { container } = await mountPage()

    expect(container.textContent).toContain("Volver a la cola")
  })

  it("si se llegó desde el historial de la carrera, el enlace de arriba vuelve al historial", async () => {
    trackNavigation("/coordinacion/revision/cola/revision-1", "/coordinacion/revision/historial?period=p1")
    vi.mocked(getReview).mockResolvedValue(detail(false))
    const { container } = await mountPage()

    expect(container.textContent).toContain("Volver al historial")
    expect(container.textContent).not.toContain("Volver a la cola")
  })

  it("de una devolución de biblioteca solo dice quién devolvió, sin su comentario", async () => {
    vi.mocked(getReview).mockResolvedValue({ ...detail(), correction_request: { justification: null, requested_at: "2026-10-30T10:00:00Z", stage: "biblioteca", requested_by: null } })
    const { container } = await mountPage()

    expect(container.textContent).toContain("Corrección solicitada por biblioteca")
    expect(container.querySelector(".review-comment")).toBeNull()
  })

  it("de una corrección de coordinación muestra el comentario en una tarjeta", async () => {
    vi.mocked(getReview).mockResolvedValue({ ...detail(), correction_request: { justification: "Revise la unidad 2", requested_at: "2026-10-30T10:00:00Z", stage: "coordinacion", requested_by: "Coordinadora Demo" } })
    const { container } = await mountPage()

    expect(container.querySelector(".review-comment")!.textContent).toContain("Revise la unidad 2")
  })

  it("pide la fecha de revisión dentro de la ventana de firma; sale con hoy si cae en el periodo y, si no, vacía y no deja firmar", async () => {
    vi.mocked(getReview).mockResolvedValue({ ...detail(), syllabus: { ...detail().syllabus, period_dates: { starts_on: "2099-01-05", ends_on: "2099-05-28" } } })
    await mountPage()

    expect(document.getElementById("signing-date")).toBeNull()
    fireEvent.click(headerButton("Firmar y aprobar")!)
    await flush()
    await fillSignatureDialog(makeTestP12("COORDINACION DEMO", "clave"), "clave")

    const dialog = document.querySelector('[role="dialog"]')!
    expect(dialog.querySelector("#signing-date")).not.toBeNull()
    expect(dialog.textContent).toContain("Fecha de revisión")
    expect(dialog.textContent).toContain("Elegir fecha")
    const submit = [...dialog.querySelectorAll("button")].find((button) => button.textContent?.trim() === "Firmar y aprobar")!
    expect(submit.disabled).toBe(true)
    expect(approveReview).not.toHaveBeenCalled()
  })

  it("firma la declaración y aprueba el sílabo", async () => {
    const success = vi.spyOn(toast, "success").mockClear()
    vi.mocked(getReview).mockResolvedValue(detail())
    vi.mocked(approveReview).mockResolvedValue({ message: "Sílabo firmado y aprobado." })
    const { container } = await mountPage()

    expect(container.textContent).not.toContain("Firmado por Docente Demo (docente)")
    expect(container.textContent).not.toContain("SW-601")
    fireEvent.click(headerButton("Firmar y aprobar")!)
    await flush()
    await fillSignatureDialog(makeTestP12("COORDINACION DEMO", "clave"), "clave")
    await confirmSignatureDialog()

    expect(approveReview).toHaveBeenCalledWith("revision-1", {
      statement: "silabos-ueb|silabo:syllabus-1|accion:aprobacion_coordinacion|huella:abc",
      cms: expect.stringMatching(/^[A-Za-z0-9+/]+=*$/),
    }, ISO_DATE)
    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith("/coordinacion/revision/cola"))
    expect(getReview).toHaveBeenCalledTimes(1)
    expect(success).toHaveBeenCalledWith("Sílabo firmado y aprobado.")
    expect(success.mock.invocationCallOrder[0]).toBeGreaterThan(vi.mocked(navigation.replace).mock.invocationCallOrder[0]!)
  })

  it("si Coordinación ya firmó el sílabo, lo aprueba sin volver a firmar", async () => {
    vi.mocked(getReview).mockResolvedValue({ ...detail(), signing_statement: null })
    vi.mocked(approveReview).mockResolvedValue({ message: "Sílabo firmado y aprobado." })
    await mountPage()

    expect(headerButton("Firmar y aprobar")).toBeUndefined()
    fireEvent.click(headerButton("Aprobar")!)
    await flush()
    const dialog = document.querySelector('[role="dialog"]')!
    const confirm = () => [...dialog.querySelectorAll("button")].find((button) => button.textContent?.trim() === "Aprobar")!
    expect(dialog.textContent).toContain("Fecha de revisión")
    expect(confirm().disabled).toBe(false)
    expect(approveReview).not.toHaveBeenCalled()

    fireEvent.click(confirm())
    await flush()
    await new Promise((resolve) => setTimeout(resolve, DIALOG_EXIT_MS + 20))
    await flush()

    expect(approveReview).toHaveBeenCalledWith("revision-1", null, ISO_DATE)
    expect(navigation.replace).toHaveBeenCalledWith("/coordinacion/revision/cola")
  })

  it("muestra en el diálogo el error de firma del servidor", async () => {
    vi.mocked(getReview).mockResolvedValue(detail())
    vi.mocked(approveReview).mockRejectedValue(new ApiError("Datos inválidos", 422, { signature: ["El certificado no es de una entidad de confianza"] }))
    await mountPage()

    fireEvent.click(headerButton("Firmar y aprobar")!)
    await flush()
    await fillSignatureDialog(makeTestP12("COORDINACION DEMO", "clave"), "clave")
    await confirmSignatureDialog()

    expect(document.querySelector('[role="dialog"]')!.textContent).toContain("El certificado no es de una entidad de confianza")
  })

  it("si el servidor falla al solicitar la corrección, lo dice en español y sin salir", async () => {
    vi.mocked(getReview).mockResolvedValue(detail())
    vi.mocked(requestCorrection).mockRejectedValue(new ApiError("Server Error", 500))
    await mountPage()

    fireEvent.click(headerButton("Solicitar corrección")!)
    await flush()
    expect(document.querySelector('[role="dialog"]')!.textContent).not.toContain("Después de que el docente corrija")
    expect(document.querySelector("#correction-destination")).toBeNull()
    type("#correction-justification", "Debe precisar el resultado observado")
    await flush()
    fireEvent.submit(document.querySelector<HTMLFormElement>("#correction-form")!)
    await flush()

    const dialog = document.querySelector('[role="dialog"]')!
    expect(dialog.textContent).toContain("No se pudo solicitar la corrección. Intente de nuevo")
    expect(dialog.textContent).not.toContain("Server Error")
    expect(navigation.replace).not.toHaveBeenCalled()
  })

  it("comenta un campo con su ícono en el PDF y lo envía con la corrección sin nota", async () => {
    vi.mocked(getReview).mockResolvedValue(commentable())
    vi.mocked(requestCorrection).mockResolvedValue({ message: "Corrección solicitada" })
    await mountPage()
    await waitFor(() => expect(document.querySelector('[data-testid="review-pdf"]')).not.toBeNull())

    fireEvent.click(document.querySelector<HTMLButtonElement>('[data-review-field="descripcion.objetivo"]')!)
    await flush()
    const dialog = document.querySelector('[role="dialog"]')!
    expect(dialog.querySelector("h2")!.textContent).toBe("Objetivo general")
    expect(document.querySelector("#review-comment")!.getAttribute("placeholder")).toBe("Escriba su comentario para el docente")
    expect(buttonNamed("Comentar")).toBeDefined()
    type("#review-comment", "Precise el objetivo")
    fireEvent.submit(document.querySelector<HTMLFormElement>("#review-comment-form")!)
    await flush()
    expect(document.querySelector('[data-review-field="descripcion.objetivo"]')!.getAttribute("data-commented")).toBe("true")

    fireEvent.click(headerButton("Solicitar corrección")!)
    await flush()
    expect(document.querySelector("#correction-justification")!.getAttribute("placeholder")).toBe("Escriba una nota general (opcional)")
    expect(document.querySelector('ul[aria-label="Comentarios en el documento"]')!.textContent).toContain("Precise el objetivo")
    expect(document.querySelector("#correction-justification")!.getAttribute("aria-required")).toBe("false")
    fireEvent.submit(document.querySelector<HTMLFormElement>("#correction-form")!)
    await flush()

    expect(requestCorrection).toHaveBeenCalledWith("revision-1", {
      justification: "",
      comments: [{ section_key: "descripcion", field_key: "objetivo", part: null, quote: null, text: "Precise el objetivo" }],
    })
  })

  it("solo los campos del docente llevan ícono; al pulsar uno comentado se cambia o se quita", async () => {
    vi.mocked(getReview).mockResolvedValue(commentable())
    await mountPage()
    await waitFor(() => expect(document.querySelector('[data-testid="review-pdf"]')).not.toBeNull())

    expect([...document.querySelectorAll("[data-review-field]")].map((button) => button.getAttribute("data-review-field"))).toEqual(["descripcion.objetivo", "descripcion.unidades", "descripcion.identificacion"])
    fireEvent.click(document.querySelector<HTMLButtonElement>('[data-review-field="descripcion.unidades"]')!)
    await flush()
    type("#review-comment", "Falta el tema")
    fireEvent.submit(document.querySelector<HTMLFormElement>("#review-comment-form")!)
    await flush()

    fireEvent.click(document.querySelector<HTMLButtonElement>('[data-review-field="descripcion.unidades"]')!)
    await flush()
    expect(buttonNamed("Guardar")).toBeDefined()
    expect(document.querySelector<HTMLTextAreaElement>("#review-comment")!.value).toBe("Falta el tema")
    fireEvent.click(buttonNamed("Quitar")!)
    await flush()

    expect(document.querySelector("[data-commented]")).toBeNull()
  })

  it("solicita corrección con la nota para el docente", async () => {
    vi.mocked(getReview).mockResolvedValue(detail())
    vi.mocked(requestCorrection).mockResolvedValue({ message: "Corrección solicitada" })
    await mountPage()

    fireEvent.click(headerButton("Solicitar corrección")!)
    await flush()
    expect(document.querySelector('[role="dialog"]')!.textContent).not.toContain("Después de que el docente corrija")
    expect(document.querySelector("#correction-destination")).toBeNull()
    type("#correction-justification", "Debe precisar el resultado observado")
    await flush()
    fireEvent.submit(document.querySelector<HTMLFormElement>("#correction-form")!)
    await flush()

    expect(requestCorrection).toHaveBeenCalledWith("revision-1", {
      justification: "Debe precisar el resultado observado",
      comments: [],
    })
    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith("/coordinacion/revision/cola"))
  })

  it("«Historial» va siempre dentro de «Más», solo, cuando no hay nada que reiniciar", async () => {
    vi.mocked(getReview).mockResolvedValue(detail())
    await mountPage()

    expect(document.querySelector('header button[aria-label="Historial"]')).toBeNull()
    const more = document.querySelector<HTMLButtonElement>('header button[aria-label="Más"]')!
    await act(async () => {
      fireEvent.pointerDown(more, { button: 0, ctrlKey: false, pointerType: "mouse" })
    })
    expect([...document.body.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent)).toEqual(["Historial"])
  })

  it("«Historial» abre y cierra el panel de versiones al lado del PDF", async () => {
    vi.mocked(getReview).mockResolvedValue(secondRevision())
    route.params = { revision: "revision-2" }
    await mountPage()
    expect(document.querySelector('header [aria-label="Historial"]')).toBeNull()

    await openHistory()
    const panel = document.querySelector<HTMLElement>('aside[aria-label="Historial de versiones"]')!
    expect(panel.textContent).toContain("Versión 2")
    expect(panel.textContent).toContain("Versión 1")

    fireEvent.click([...panel.querySelectorAll("button")].find((button) => button.getAttribute("aria-label") === "Cerrar")!)
    await flush()
    expect(document.querySelector('aside[aria-label="Historial de versiones"]')).toBeNull()
    route.params = { revision: "revision-1" }
  })

  it("al pulsar una versión anterior muestra su PDF sin estado, sin aviso y sin acciones", async () => {
    vi.mocked(getReview).mockResolvedValue(secondRevision())
    route.params = { revision: "revision-2" }
    await mountPage()
    await openHistory()
    const panel = document.querySelector<HTMLElement>('aside[aria-label="Historial de versiones"]')!

    fireEvent.click([...panel.querySelectorAll("button")].find((button) => button.textContent?.includes("Versión 1"))!)
    await flush()

    expect(getReviewPdf).toHaveBeenLastCalledWith("revision-1")
    expect(document.body.textContent).not.toContain("solo consulta")
    expect(document.body.textContent).not.toContain("En revisión")
    expect(buttonNamed("Solicitar corrección")).toBeUndefined()
    route.params = { revision: "revision-1" }
  })

  it("«Descargar» sale en la cabecera solo con el sílabo aprobado y la versión vigente a la vista", async () => {
    const approved = { ...detail(false), syllabus: { ...detail(false).syllabus, state: "aprobado", estado_visible: "aprobado" } } as ReviewDetail
    const saved: string[] = []
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      saved.push(this.download)
    })
    URL.revokeObjectURL = vi.fn()
    vi.mocked(getReview).mockResolvedValue(approved)
    await mountPage()

    fireEvent.click(headerButton("Descargar")!)
    await flush()
    expect(saved).toEqual([expect.stringMatching(/^Sílabo .+\.pdf$/)])
    anchorClick.mockRestore()
    cleanup()

    vi.mocked(getReview).mockResolvedValue(detail())
    await mountPage()
    expect(headerButton("Descargar")).toBeUndefined()
  })

  it("deja el menú lateral a la vista mientras se revisa", async () => {
    await mountPage()
    expect(sidebarHidden.value).toBe(0)
  })

  it("muestra el PDF de la revisión dentro de la página con PDF.js: con íconos para comentar mientras decide y sin ellos si no", async () => {
    vi.mocked(getReview).mockResolvedValue(detail())
    const deciding = await mountPage()

    expect(getReviewPdf).toHaveBeenCalledWith("revision-1")
    expect(deciding.container.querySelector('[data-testid="review-pdf"]')).not.toBeNull()
    expect(deciding.container.querySelector("iframe[data-document-pdf]")).toBeNull()
    deciding.unmount()

    vi.mocked(getReview).mockResolvedValue(detail(false))
    const { container } = await mountPage()
    await waitFor(() => expect(container.querySelector('[data-testid="pdf-viewer"]')).not.toBeNull())
    expect(container.querySelector('[data-testid="pdf-viewer"]')!.getAttribute("title")).toBe("Documento del sílabo")
    expect(container.querySelector('[data-testid="review-pdf"]')).toBeNull()
    expect(container.querySelector(".free-text-table")).toBeNull()
  })

  it("si el PDF no se puede preparar, lo avisa y muestra la vista armada para no trabar la revisión", async () => {
    vi.mocked(getReview).mockResolvedValue(detail())
    vi.mocked(getReviewPdf).mockRejectedValue(new ApiError("No se pudo preparar la vista previa", 503))
    const { container } = await mountPage()

    expect(container.querySelector("iframe[data-document-pdf]")).toBeNull()
    expect(container.textContent).toContain("No se pudo mostrar el documento")
    const preview = container.querySelector<HTMLElement>('[data-review-fallback] [aria-label="Vista previa del sílabo"]')!
    expect(preview.textContent).toContain("PROGRAMA DE ASIGNATURA (SÍLABO)")
    expect(preview.textContent).toContain("Contenido enviado")
    expect(preview.querySelector(".free-text-table")!.textContent).toContain("Semana 1")
    expect(preview.textContent).toContain("Texto institucional")
  })

  it("no hay comentarios por pregunta, ni «Comparar» o «Resaltar», ni lista de cambios", async () => {
    vi.mocked(getReview).mockResolvedValue({
      ...secondRevision(),
      previous_comments: { revision_number: 1, commented_by: "Coordinadora Demo", commented_at: "2026-10-30T10:00:00Z", note: null, comments: [{ section_key: "descripcion", field_key: "objetivo", label: "Objetivo general", part: null, quote: null, text: "Precise el objetivo", before: doc("Texto viejo"), after: doc("Texto nuevo"), changed: true }] },
    } as ReviewDetail)
    vi.mocked(getReviewPdf).mockRejectedValue(new ApiError("No se pudo preparar la vista previa", 503))
    const { container } = await mountPage()

    fireEvent.mouseUp([...container.querySelectorAll<HTMLElement>("[data-review-fallback] p")].find((element) => element.textContent?.includes("Contenido enviado"))!)
    await flush()
    expect(buttonNamed("Comentar")).toBeUndefined()
    expect(buttonNamed("Agregar")).toBeUndefined()
    expect(container.querySelector("[data-review-panel], [data-previous-comments], [data-review-comment]")).toBeNull()
    expect(headerButton("Comparar con la versión anterior")).toBeUndefined()
    expect(headerButton("Resaltar cambios")).toBeUndefined()
    expect(container.querySelector('[aria-label="Versión anterior"]')).toBeNull()
    expect(container.textContent).not.toContain("Cambios desde el envío anterior")
  })

  it("«Solicitar corrección» pide la nota para el docente y no envía sin ella", async () => {
    vi.mocked(getReview).mockResolvedValue(commentable())
    await mountPage()
    fireEvent.click(headerButton("Solicitar corrección")!)
    await flush()
    const label = document.querySelector('label[for="correction-justification"]')!.textContent
    expect(label).toContain("Nota para el docente")
    expect(label).toContain("(obligatorio)")
    expect(document.querySelector("#correction-justification")!.getAttribute("placeholder")).toBe("Escriba su nota para el docente")
    fireEvent.submit(document.querySelector<HTMLFormElement>("#correction-form")!)
    await flush()
    expect(document.querySelector('[role="dialog"]')!.textContent).toContain("Escriba la nota para el docente")
    expect(requestCorrection).not.toHaveBeenCalled()
  })

  it("reinicia un sílabo aprobado desde «Más» después de confirmar lo que se borra, y vuelve a la cola", async () => {
    vi.mocked(getReview).mockResolvedValue({ ...detail(), reset: { allowed: true, erases_history: true, revisions: 2, signatures: 3, has_pdf: true } })
    vi.mocked(resetSyllabus).mockResolvedValue({ message: "Sílabo reiniciado" })
    await mountPage()

    await openMore()
    expect([...document.body.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent)).toEqual(["Historial", "Reiniciar sílabo"])
    expect([...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')].some((item) => item.textContent?.includes("Eliminar"))).toBe(false)
    await chooseRestart()

    expect(resetSyllabus).not.toHaveBeenCalled()
    expect(restartDialog()!.textContent).toContain("¿Reiniciar sílabo?")
    expect(restartDialog()!.textContent).toContain("2 revisiones, 3 firmas y el PDF")
    expect(restartDialog()!.textContent).toContain("se crea un sílabo nuevo")
    expect(restartDialog()!.textContent).not.toContain("con su contenido")
    expect(document.body.querySelector("#restart-reason")).toBeNull()
    expect(restartDialogButton("Reiniciar sílabo").className).toContain("destructive")
    fireEvent.click(restartDialogButton("Reiniciar sílabo"))
    await flush()

    expect(resetSyllabus).toHaveBeenCalledWith("syllabus-1")
    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith("/coordinacion/revision/cola"))
  })

  it("al cancelar el reinicio no llama a la API ni sale de la revisión", async () => {
    vi.mocked(getReview).mockResolvedValue({ ...detail(), reset: { allowed: true, erases_history: true, revisions: 1, signatures: 1, has_pdf: false } })
    await mountPage()
    await openMore()
    await chooseRestart()

    expect(restartDialog()!.textContent).toContain("1 revisión y 1 firma")
    expect(restartDialog()!.textContent).not.toContain("PDF")
    fireEvent.click(restartDialogButton("Cancelar"))
    await flush()

    expect(resetSyllabus).not.toHaveBeenCalled()
    expect(navigation.replace).not.toHaveBeenCalled()
  })

  it("distingue un fallo inicial de carga y permite reintentar", async () => {
    vi.mocked(getReview).mockRejectedValueOnce(new ApiError("Revisión no disponible", 503))
    const { container } = await mountPage()

    expect(container.textContent).toContain("Revisión no disponible")
    expect(container.textContent).toContain("Reintentar")

    vi.mocked(getReview).mockResolvedValueOnce(detail())
    fireEvent.click([...container.querySelectorAll("button")].find((button) => button.textContent?.includes("Reintentar"))!)
    await flush()

    expect(getReview).toHaveBeenCalledTimes(2)
    expect(container.textContent).toContain("Arquitectura de Software")
  })

  it("al solicitar corrección, el diálogo se desvanece con el comentario escrito y luego vuelve a la cola", async () => {
    simulateExitAnimation()
    vi.mocked(getReview).mockResolvedValue(detail())
    vi.mocked(requestCorrection).mockResolvedValue({ message: "Corrección solicitada" })
    await mountPage()
    fireEvent.click(headerButton("Solicitar corrección")!)
    await flush()
    const textarea = (): HTMLTextAreaElement => document.querySelector<HTMLTextAreaElement>("#correction-justification")!
    type("#correction-justification", "Debe precisar el resultado observado")
    await flush()

    fireEvent.submit(document.querySelector<HTMLFormElement>("#correction-form")!)
    await flush()

    expect(requestCorrection).toHaveBeenCalled()
    expect(document.querySelector<HTMLElement>('[role="dialog"]')!.dataset.state).toBe("closed")
    expect(textarea().value).toBe("Debe precisar el resultado observado")
    expect(navigation.replace).not.toHaveBeenCalled()
    await exit()
    expect(navigation.replace).toHaveBeenCalledWith("/coordinacion/revision/cola")
  })

  it("al reiniciar sin borrar el historial, refresca la revisión sin salir de ella", async () => {
    vi.mocked(getReview)
      .mockResolvedValueOnce({ ...detail(), reset: { allowed: true, erases_history: false, revisions: 1, signatures: 0, has_pdf: false } })
      .mockResolvedValue({ ...detail(), reset: { allowed: false } })
    vi.mocked(resetSyllabus).mockResolvedValue({ message: "Sílabo reiniciado" })
    await mountPage()
    await openMore()
    await confirmRestart()

    expect(resetSyllabus).toHaveBeenCalledWith("syllabus-1")
    await waitFor(() => expect(getReview).toHaveBeenCalledTimes(2))
    expect(navigation.replace).not.toHaveBeenCalled()
  })

  it("si el servidor rechaza el reinicio no sale de la revisión", async () => {
    vi.mocked(getReview).mockResolvedValue({ ...detail(), reset: { allowed: true, erases_history: true, revisions: 1, signatures: 0, has_pdf: false } })
    vi.mocked(resetSyllabus).mockRejectedValue(new ApiError("Datos inválidos.", 422, { syllabus: ["Solo se reinicia un sílabo aprobado."] }))
    await mountPage()
    await openMore()
    await confirmRestart()

    expect(resetSyllabus).toHaveBeenCalledWith("syllabus-1")
    expect(navigation.replace).not.toHaveBeenCalled()
  })
})
