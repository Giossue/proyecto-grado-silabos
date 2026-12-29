import { cleanup, fireEvent, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client"
import { approveReview, getReview, getReviewPdf, requestCorrection, returnSyllabusToDraft, type ReviewDetail } from "@/api/reviews"
import { getSession } from "@/api/session"
import { DIALOG_EXIT_MS } from "@/lib/dialogExit"
import { trackNavigation } from "@/lib/goBack"
import { toast } from "@/lib/toast"
import { makeTestP12 } from "@/lib/signature/testCertificate"
import CoordinationReviewDetailPage from "./CoordinationReviewDetailPage"
import { navigation } from "@/test/nextNavigation"
import { NotFoundBoundary } from "@/test/notFoundBoundary"
import { flush, renderWithProviders } from "@/test/render"
import { sessionState } from "@/state/session"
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
  returnSyllabusToDraft: vi.fn(),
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
  may_return_to_draft: false,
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
const chooseReturn = async (): Promise<void> => {
  fireEvent.click([...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((item) => item.textContent?.includes("Devolver a borrador"))!)
  await flush()
}
const returnDialog = (): HTMLElement | null => document.querySelector<HTMLElement>('[role="dialog"]')
const returnDialogButton = (name: string): HTMLButtonElement =>
  [...returnDialog()!.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent?.trim() === name)!
const confirmReturn = async (): Promise<void> => {
  await chooseReturn()
  fireEvent.click(returnDialogButton("Devolver a borrador"))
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

const signIn = (id: string): void =>
  sessionState.replace({ user: { id, name: "Coordinación Demo", email: "", email_verified: true, can_edit_identity: false }, active_role: null, available_roles: [] })
const commentOn = async (field: string, text: string): Promise<void> => {
  await waitFor(() => expect(document.querySelector('[data-testid="review-pdf"]')).not.toBeNull())
  fireEvent.click(document.querySelector<HTMLButtonElement>(`[data-review-field="${field}"]`)!)
  await flush()
  type("#review-comment", text)
  fireEvent.submit(document.querySelector<HTMLFormElement>("#review-comment-form")!)
  await flush()
}
const openCorrection = async (): Promise<void> => {
  fireEvent.click(headerButton("Solicitar corrección")!)
  await flush()
}
const writeNote = async (text: string): Promise<void> => {
  type("#correction-justification", text)
  await flush()
}
const commentedFields = (): (string | null)[] => [...document.querySelectorAll("[data-commented]")].map((button) => button.getAttribute("data-review-field"))
const noteText = (): string => document.querySelector<HTMLTextAreaElement>("#correction-justification")!.value
const leaveAndReturn = async (view: { unmount: () => void }) => {
  view.unmount()
  await flush()
  return mountPage()
}
const asksBeforeClosing = (): boolean => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }))

const ISO_DATE = expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/)

describe("CoordinationReviewDetailPage", () => {
  beforeEach(() => {
    document.head.querySelectorAll("style[data-exit]").forEach((style) => style.remove())
    window.localStorage.clear()
    for (const mock of [approveReview, getReview, getReviewPdf, requestCorrection, returnSyllabusToDraft]) vi.mocked(mock).mockReset()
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
    expect([...header.querySelectorAll("p")].map((item) => item.textContent)).toEqual(["Estado:En coordinación", "Historial:1 movimiento"])
    expect(header.textContent).not.toContain("Docente Demo")
    expect(header.textContent).not.toContain("2026-2027")
  })

  it("bajo el título van el estado y, debajo, el historial, no el paralelo ni la jornada que ya salen en el sílabo", async () => {
    const review = detail()
    vi.mocked(getReview).mockResolvedValue({ ...review, syllabus: { ...review.syllabus, parallels: ["A"], shift: "Matutina" } })
    const { container } = await mountPage()

    const header = container.querySelector("header")!
    expect([...header.querySelectorAll("p")].map((item) => item.textContent)).toEqual(["Estado:En coordinación", "Historial:1 movimiento"])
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

  it("de una devolución de biblioteca solo el estado dice quién devolvió, sin su comentario ni texto después", async () => {
    vi.mocked(getReview).mockResolvedValue({ ...detail(), syllabus: { ...detail().syllabus, estado_visible: "correccion_biblioteca" }, correction_request: { justification: null, requested_at: "2026-10-30T10:00:00Z", stage: "biblioteca", requested_by: null } })
    const { container } = await mountPage()

    expect(container.textContent!.match(/Corrección solicitada por biblioteca/gi)).toHaveLength(1)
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

  describe("lo escrito sin enviar", () => {
    beforeEach(() => {
      vi.mocked(getReview).mockResolvedValue(commentable())
      signIn("coordinator-1")
    })
    afterEach(() => {
      vi.restoreAllMocks()
      sessionState.replace(null)
    })

    it("sigue ahí al salir y volver: los comentarios, sus cambios y la nota", async () => {
      const info = vi.spyOn(toast, "info")
      const first = await mountPage()
      await commentOn("descripcion.objetivo", "Precise el objetivo")
      await commentOn("descripcion.unidades", "Falta el tema")
      await commentOn("descripcion.objetivo", "Precise el objetivo general")
      await openCorrection()
      await writeNote("Revise la bibliografía")
      expect(info).not.toHaveBeenCalled()

      await leaveAndReturn(first)
      expect(info.mock.calls).toEqual([["Se recuperaron 2 comentarios que no se habían enviado"]])
      expect(commentedFields()).toEqual(["descripcion.objetivo", "descripcion.unidades"])
      await openCorrection()
      expect(noteText()).toBe("Revise la bibliografía")
      fireEvent.submit(document.querySelector<HTMLFormElement>("#correction-form")!)
      await flush()
      expect(vi.mocked(requestCorrection).mock.calls[0]![1].comments!.map((comment) => comment.text)).toEqual(["Precise el objetivo general", "Falta el tema"])
    })

    it("si se pulsa «Quitar», no vuelve", async () => {
      const first = await mountPage()
      await commentOn("descripcion.objetivo", "Precise el objetivo")
      await openCorrection()
      fireEvent.click(buttonNamed("Quitar")!)
      await flush()

      await leaveAndReturn(first)
      expect(commentedFields()).toEqual([])
      expect(window.localStorage.length).toBe(0)
    })

    it("se borra al enviar la corrección, y si el envío falla se conserva", async () => {
      vi.mocked(requestCorrection).mockRejectedValueOnce(new ApiError("Server Error", 500)).mockResolvedValue({ message: "Corrección solicitada" })
      const first = await mountPage()
      await commentOn("descripcion.objetivo", "Precise el objetivo")
      await openCorrection()
      const send = async (): Promise<void> => {
        fireEvent.submit(document.querySelector<HTMLFormElement>("#correction-form")!)
        await flush()
      }
      await send()
      expect(commentedFields()).toEqual(["descripcion.objetivo"])

      await send()
      await leaveAndReturn(first)
      expect(commentedFields()).toEqual([])
    })

    it("se borra al aprobar", async () => {
      vi.mocked(getReview).mockResolvedValue({ ...commentable(), signing_statement: null })
      vi.mocked(approveReview).mockResolvedValue({ message: "Sílabo aprobado" })
      const first = await mountPage()
      await commentOn("descripcion.objetivo", "Precise el objetivo")
      fireEvent.click(headerButton("Aprobar")!)
      await flush()
      fireEvent.click([...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find((button) => button.textContent?.trim() === "Aprobar")!)
      await flush()
      expect(approveReview).toHaveBeenCalledTimes(1)

      await leaveAndReturn(first)
      expect(commentedFields()).toEqual([])
    })

    it("con el proceso en pausa se conserva; cuando la revisión ya no está en Coordinación se descarta", async () => {
      const first = await mountPage()
      await commentOn("descripcion.objetivo", "Precise el objetivo")
      vi.mocked(getReview).mockResolvedValue({ ...commentable(), can_decide: false, decision_block: "En pausa" })
      const paused = await leaveAndReturn(first)
      expect(window.localStorage.length).toBe(1)

      const base = commentable()
      vi.mocked(getReview).mockResolvedValue({ ...base, can_decide: false, syllabus: { ...base.syllabus, stage: "biblioteca" } })
      await leaveAndReturn(paused)
      expect(window.localStorage.length).toBe(0)
    })

    it("no lo ve otra persona que ingrese en el mismo equipo", async () => {
      const first = await mountPage()
      await commentOn("descripcion.objetivo", "Precise el objetivo")
      first.unmount()
      signIn("coordinator-2")
      const other = await mountPage()
      await waitFor(() => expect(document.querySelector('[data-testid="review-pdf"]')).not.toBeNull())
      expect(commentedFields()).toEqual([])
      other.unmount()
      signIn("coordinator-1")
      await mountPage()
      expect(commentedFields()).toEqual(["descripcion.objetivo"])
    })

    it("al cerrar la pestaña pregunta solo por el comentario a medio escribir, no por lo guardado", async () => {
      await mountPage()
      await commentOn("descripcion.objetivo", "Precise el objetivo")
      expect(asksBeforeClosing()).toBe(false)
      fireEvent.click(document.querySelector<HTMLButtonElement>('[data-review-field="descripcion.unidades"]')!)
      await flush()
      expect(asksBeforeClosing()).toBe(false)
      type("#review-comment", "Falta el te")
      await flush()
      expect(asksBeforeClosing()).toBe(true)
    })

    it("si el navegador no deja guardar, el comentario funciona igual y se pregunta antes de cerrar", async () => {
      vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw new DOMException("lleno", "QuotaExceededError")
      })
      const first = await mountPage()
      await commentOn("descripcion.objetivo", "Precise el objetivo")
      expect(commentedFields()).toEqual(["descripcion.objetivo"])
      expect(asksBeforeClosing()).toBe(true)
      await leaveAndReturn(first)
      expect(commentedFields()).toEqual(["descripcion.objetivo"])
      await openCorrection()
      fireEvent.click(buttonNamed("Quitar")!)
      await flush()
      expect(asksBeforeClosing()).toBe(false)
    })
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

  it("si no se puede devolver a borrador no hay menú «Más»: el historial se ve en su chip, bajo el título", async () => {
    vi.mocked(getReview).mockResolvedValue(detail())
    await mountPage()

    expect(headerButton("Más")).toBeUndefined()
    expect(headerButton("1 movimiento")).toBeTruthy()
  })

  it("«Descargar» sale en la cabecera solo con el sílabo aprobado", async () => {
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
    expect(container.querySelector('[data-testid="pdf-viewer"]')!.closest(".max-w-396")).not.toBeNull()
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

  it("con el plazo vencido, «Solicitar corrección» y los campos explican que falta una prórroga, sin dejar escribir ni borrar lo guardado", async () => {
    const LATE = "El plazo de entrega venció. Para pedir una corrección, Administración debe prorrogarlo"
    vi.mocked(getReview).mockResolvedValue(commentable())
    const first = await mountPage()
    fireEvent.click(document.querySelector("[data-review-field]")!)
    await flush()
    fireEvent.change(document.querySelector("#review-comment")!, { target: { value: "Precise el objetivo" } })
    fireEvent.submit(document.querySelector("#review-comment-form")!)
    await flush()
    first.unmount()

    vi.mocked(getReview).mockResolvedValue({ ...commentable(), deadline_passed: true })
    await mountPage()
    fireEvent.click(headerButton("Solicitar corrección")!)
    await flush()
    expect(document.querySelector('[role="dialog"]')!.textContent).toContain(LATE)
    expect(document.querySelector("#correction-form")).toBeNull()
    expect(requestCorrection).not.toHaveBeenCalled()
    fireEvent.click([...document.querySelectorAll('[role="dialog"] button')].find((button) => button.textContent === "Cerrar")!)
    await flush()

    fireEvent.click(document.querySelector("[data-review-field]")!)
    await flush()
    expect(document.querySelector("#review-comment")).toBeNull()
    expect(document.querySelector('[role="dialog"]')!.textContent).toContain(LATE)
    expect(document.querySelector("[data-commented]")).not.toBeNull()
    expect(headerButton("Firmar y aprobar")).toBeDefined()
  })

  it("devuelve a borrador un sílabo aprobado desde «Más» después de confirmar, y refresca la revisión sin salir de ella", async () => {
    vi.mocked(getReview)
      .mockResolvedValueOnce({ ...detail(), may_return_to_draft: true })
      .mockResolvedValue({ ...detail(), may_return_to_draft: false })
    vi.mocked(returnSyllabusToDraft).mockResolvedValue({ message: "Sílabo devuelto a borrador." })
    await mountPage()

    await openMore()
    expect([...document.body.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent)).toEqual(["Devolver a borrador"])
    await chooseReturn()

    expect(returnSyllabusToDraft).not.toHaveBeenCalled()
    expect(returnDialog()!.textContent).toContain("¿Devolver a borrador?")
    expect(returnDialog()!.textContent).toContain("El docente conserva lo que escribió y deberá enviarlo y firmarlo de nuevo")
    expect(returnDialog()!.textContent).not.toMatch(/elimin|no se puede deshacer/i)
    expect(returnDialogButton("Devolver a borrador").dataset.variant).toBeUndefined()
    fireEvent.click(returnDialogButton("Devolver a borrador"))
    await flush()

    expect(returnSyllabusToDraft).toHaveBeenCalledWith("syllabus-1")
    await waitFor(() => expect(getReview).toHaveBeenCalledTimes(2))
    expect(navigation.replace).not.toHaveBeenCalled()
    await waitFor(() => expect(headerButton("Más")).toBeUndefined())
  })

  it("con el plazo vencido, avisa que el docente necesitará una prórroga; al cancelar no llama a la API ni sale", async () => {
    vi.mocked(getReview).mockResolvedValue({ ...detail(), may_return_to_draft: true, deadline_passed: true })
    await mountPage()
    await openMore()
    await chooseReturn()

    expect(returnDialog()!.textContent).toContain("El plazo de entrega ya venció: no podrá editarlo hasta que Administración lo prorrogue")
    fireEvent.click(returnDialogButton("Cancelar"))
    await flush()

    expect(returnSyllabusToDraft).not.toHaveBeenCalled()
    expect(navigation.replace).not.toHaveBeenCalled()
  })

  it("si la revisión ya no existe muestra 404", async () => {
    const silent = vi.spyOn(console, "error").mockImplementation(() => undefined)
    vi.mocked(getReview).mockRejectedValue(new ApiError("No se encontró el registro.", 404))
    const { container } = renderWithProviders(<NotFoundBoundary><CoordinationReviewDetailPage /></NotFoundBoundary>)
    await flush(5)

    expect(container.querySelector('[data-testid="not-found"]')).not.toBeNull()
    expect(container.textContent).not.toContain("No se encontró el registro")
    silent.mockRestore()
  })

  it("distingue un fallo inicial de carga y permite reintentar", async () => {
    vi.mocked(getReview).mockRejectedValueOnce(new ApiError("Revisión no disponible", 503))
    const { container } = await mountPage()

    expect(container.textContent).toContain("Revisión no disponible")
    expect(container.textContent).toContain("Reintentar")
    expect(container.textContent).toContain("Volver a la cola")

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

  it("si el servidor no lo permite, dice por qué y no sale de la revisión", async () => {
    const error = vi.spyOn(toast, "error").mockClear()
    vi.mocked(getReview).mockResolvedValue({ ...detail(), may_return_to_draft: true })
    vi.mocked(returnSyllabusToDraft).mockRejectedValue(new ApiError("Datos inválidos.", 422, { syllabus: ["Solo se devuelve a borrador un sílabo aprobado."] }))
    await mountPage()
    await openMore()
    await confirmReturn()

    expect(returnSyllabusToDraft).toHaveBeenCalledWith("syllabus-1")
    expect(error).toHaveBeenCalledWith("Solo se devuelve a borrador un sílabo aprobado")
    expect(navigation.replace).not.toHaveBeenCalled()
  })
})
