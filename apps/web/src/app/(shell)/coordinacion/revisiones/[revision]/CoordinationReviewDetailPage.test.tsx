import { cleanup, fireEvent, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client"
import { approveReview, compareReviews, getReview, requestCorrection, resetSyllabus, type ReviewDetail } from "@/api/reviews"
import { getSession } from "@/api/session"
import { DIALOG_EXIT_MS } from "@/lib/dialogExit"
import { trackNavigation } from "@/lib/goBack"
import { toast } from "@/lib/toast"
import { makeTestP12 } from "@/lib/signature/testCertificate"
import CoordinationReviewDetailPage from "./CoordinationReviewDetailPage"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"
import { confirmSignatureDialog, fillSignatureDialog } from "@/test/signatureDialog"

const route = vi.hoisted(() => ({ params: { revision: "revision-1" } as Record<string, string> }))

vi.mock("next/navigation", async () => ({ ...(await import("@/test/nextNavigation")), useParams: () => route.params }))
vi.mock("@/components/domain/RoleDeadlineBanner", () => ({ RoleDeadlineBanner: () => <div data-testid="role-deadline-banner" /> }))
vi.mock("@/api/session", () => ({ getSession: vi.fn() }))
vi.mock("@/api/reviews", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/reviews")>()),
  approveReview: vi.fn(),
  compareReviews: vi.fn(),
  getReview: vi.fn(),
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
const cellText = (text: string): HTMLElement =>
  [...document.querySelectorAll<HTMLElement>("[data-field-key] p, [data-field-key] td")].find((element) => element.textContent === text || element.textContent?.trim() === text)!
const pointAt = (element: Element): void => {
  fireEvent.mouseUp(element)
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

/** Elige en el calendario el primer día disponible para la «Fecha de revisión». */
async function chooseReviewDate(): Promise<void> {
  fireEvent.click(document.getElementById("fecha-revision")!)
  await flush()
  const day = [...document.querySelectorAll<HTMLButtonElement>('[role="grid"] button')].find((button) => !button.disabled)!
  fireEvent.click(day)
  await flush()
}

const ISO_DATE = expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/)

describe("CoordinationReviewDetailPage", () => {
  beforeEach(() => {
    document.head.querySelectorAll("style[data-exit]").forEach((style) => style.remove())
    for (const mock of [approveReview, compareReviews, getReview, requestCorrection, resetSyllabus]) vi.mocked(mock).mockReset()
    navigation.reset("/coordinacion/revisiones/revision-1")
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

  it("si se llegó desde el historial de la carrera, el enlace de arriba vuelve al historial", async () => {
    trackNavigation("/coordinacion/revisiones/revision-1", "/coordinacion/historial?period=p1")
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

  it("pide la fecha de revisión dentro de la ventana de firma y no deja firmar sin ella", async () => {
    vi.mocked(getReview).mockResolvedValue(detail())
    await mountPage()

    expect(document.getElementById("fecha-revision")).toBeNull()
    fireEvent.click(headerButton("Firmar y aprobar")!)
    await flush()
    await fillSignatureDialog(makeTestP12("COORDINACION DEMO", "clave"), "clave")

    const dialog = document.querySelector('[role="dialog"]')!
    expect(dialog.querySelector("#fecha-revision")).not.toBeNull()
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
    await chooseReviewDate()
    await fillSignatureDialog(makeTestP12("COORDINACION DEMO", "clave"), "clave")
    await confirmSignatureDialog()

    expect(approveReview).toHaveBeenCalledWith("revision-1", {
      statement: "silabos-ueb|silabo:syllabus-1|accion:aprobacion_coordinacion|huella:abc",
      cms: expect.stringMatching(/^[A-Za-z0-9+/]+=*$/),
    }, ISO_DATE)
    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith("/coordinacion/revisiones"))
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
    expect(confirm().disabled).toBe(true)
    expect(approveReview).not.toHaveBeenCalled()

    await chooseReviewDate()
    fireEvent.click(confirm())
    await flush()
    await new Promise((resolve) => setTimeout(resolve, DIALOG_EXIT_MS + 20))
    await flush()

    expect(approveReview).toHaveBeenCalledWith("revision-1", null, ISO_DATE)
    expect(navigation.replace).toHaveBeenCalledWith("/coordinacion/revisiones")
  })

  it("muestra en el diálogo el error de firma del servidor", async () => {
    vi.mocked(getReview).mockResolvedValue(detail())
    vi.mocked(approveReview).mockRejectedValue(new ApiError("Datos inválidos", 422, { signature: ["El certificado no es de una entidad de confianza"] }))
    await mountPage()

    fireEvent.click(headerButton("Firmar y aprobar")!)
    await flush()
    await chooseReviewDate()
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

  it("solicita corrección con un comentario general", async () => {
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
    })
    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith("/coordinacion/revisiones"))
  })

  it("comenta una parte del sílabo: «Comentar» en el campo, el comentario queda debajo y se envía sin nota general", async () => {
    vi.mocked(getReview).mockResolvedValue(commentable())
    vi.mocked(requestCorrection).mockResolvedValue({ message: "Corrección solicitada" })
    await mountPage()

    pointAt(cellText("Semana 1: Introducción"))
    fireEvent.click(buttonNamed("Comentar")!)
    await flush()
    expect(document.querySelector('[role="dialog"]')!.textContent).toContain("Planificación › Fila 1")
    type("#comment-text", "Agregue los resultados de la semana")
    fireEvent.submit(document.querySelector<HTMLFormElement>("#comment-form")!)
    await flush()
    await exit()

    expect(document.querySelector('[data-field-key="unidades"] [data-review-comment]')!.textContent).toContain("Agregue los resultados de la semana")
    fireEvent.click(headerButton("Solicitar corrección (1)")!)
    await flush()
    fireEvent.submit(document.querySelector<HTMLFormElement>("#correction-form")!)
    await flush()

    expect(requestCorrection).toHaveBeenCalledWith("revision-1", {
      comments: [{ section_key: "descripcion", field_key: "unidades", part: "Fila 1", quote: null, text: "Agregue los resultados de la semana" }],
    })
  })

  it("guarda la cita del texto elegido", async () => {
    vi.mocked(getReview).mockResolvedValue(commentable())
    await mountPage()
    const text = cellText("Contenido enviado")
    const range = document.createRange()
    range.setStart(text.firstChild!, 0)
    range.setEnd(text.firstChild!, 9)
    window.getSelection()!.removeAllRanges()
    window.getSelection()!.addRange(range)
    pointAt(text)
    fireEvent.click(buttonNamed("Comentar")!)
    await flush()
    expect(document.querySelector('[role="dialog"] mark')!.textContent).toBe("Contenido")
    window.getSelection()!.removeAllRanges()
  })

  it("no ofrece «Comentar» en lo que pone la plantilla, la malla o el proyecto de carrera, y dice por qué", async () => {
    vi.mocked(getReview).mockResolvedValue(commentable())
    await mountPage()

    pointAt(cellText("Texto institucional"))
    expect(buttonNamed("Comentar")).toBeUndefined()
    expect(document.querySelector('[role="status"]')!.textContent).toBe("Esto lo pone la plantilla de Administración")

    pointAt(document.querySelector('[data-origin="malla"]')!)
    expect(buttonNamed("Comentar")).toBeUndefined()
    expect(document.querySelector('[role="status"]')!.textContent).toBe("Esto viene de la malla: corríjalo en Malla")

    pointAt(cellText("Contenido heredado"))
    expect(buttonNamed("Comentar")).toBeUndefined()
    expect(document.querySelector('[role="status"]')!.textContent).toBe("Esto lo pone Coordinación en el proyecto de carrera")
  })

  it("la marca de lo que viene de la malla lleva su propio color de texto, el del documento, y no hereda el blanco de una celda azul", async () => {
    vi.mocked(getReview).mockResolvedValue(commentable())
    await mountPage()
    const mark = document.querySelector('[data-origin="malla"]')!
    expect(mark.classList.contains("bg-muted")).toBe(true)
    expect(mark.classList.contains("text-(--document-text)")).toBe(true)
  })

  it("sin comentarios ni nota general pide al menos uno y no envía", async () => {
    vi.mocked(getReview).mockResolvedValue(commentable())
    await mountPage()
    fireEvent.click(headerButton("Solicitar corrección")!)
    await flush()
    fireEvent.submit(document.querySelector<HTMLFormElement>("#correction-form")!)
    await flush()
    expect(document.querySelector('[role="dialog"]')!.textContent).toContain("Deje al menos un comentario o la nota general")
    expect(requestCorrection).not.toHaveBeenCalled()
  })

  it("en la versión siguiente muestra cada comentario anterior con el texto de antes y el de ahora", async () => {
    vi.mocked(getReview).mockResolvedValue({
      ...commentable(),
      previous_comments: {
        revision_number: 1,
        commented_by: "Coordinadora Demo",
        commented_at: "2026-10-30T10:00:00Z",
        note: null,
        comments: [{ section_key: "descripcion", field_key: "objetivo", label: "Objetivo general", part: null, quote: "Contenido", text: "Precise el objetivo", before: doc("Texto viejo"), after: doc("Texto nuevo"), changed: true }],
      },
    } as ReviewDetail)
    await mountPage()
    const panel = document.querySelector("[data-previous-comments]")!
    expect(panel.textContent).toContain("Lo que se pidió en la versión 1")
    expect(panel.textContent).toContain("Precise el objetivo")
    expect(panel.textContent).toContain("Cambiado")
    expect(panel.textContent).toContain("Texto viejo")
    expect(panel.textContent).toContain("Texto nuevo")
  })

  it("reinicia un sílabo aprobado desde «Más» después de confirmar lo que se borra, y vuelve a la cola", async () => {
    vi.mocked(getReview).mockResolvedValue({ ...detail(), reset: { allowed: true, erases_history: true, revisions: 2, signatures: 3, has_pdf: true } })
    vi.mocked(resetSyllabus).mockResolvedValue({ message: "Sílabo reiniciado" })
    await mountPage()

    await openMore()
    expect(document.body.querySelectorAll('[role="menuitem"]')).toHaveLength(1)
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
    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith("/coordinacion/revisiones"))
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

  it("el historial lleva a su propia pantalla de versiones", async () => {
    vi.mocked(getReview).mockResolvedValue(detail())
    const { container } = await mountPage()

    expect(container.querySelector('[aria-label="Historial"]')).not.toBeNull()
  })

  it("desde la segunda versión «Comparar» muestra la anterior al lado y marca los campos que cambiaron solo en la actual", async () => {
    const second = detail()
    second.revision = { ...second.revision, id: "revision-2", number: 2 }
    second.history = [...second.history, { id: "revision-2", number: 2, submitted_at: "2026-09-20T10:00:00Z", submitted_by: "Docente Demo", approved_at: null }]
    vi.mocked(getReview).mockResolvedValue(second)
    vi.mocked(compareReviews).mockResolvedValue({
      syllabus: { id: "syllabus-1", subject: "Arquitectura de Software", code: "SW-601", period: "2026-2027" },
      comparison: { before_revision: 1, after_revision: 2, changed_fields: 1, changes: [{ section_key: "descripcion", section_title: "Descripción", field_key: "objetivo", label: "Objetivo general", quien_llena: "docente", change: "modified", before: null, after: null }] },
    } as never)
    const { container } = await mountPage()

    expect(container.querySelector("[data-change-mark]")).toBeNull()
    expect(container.querySelector('[aria-label="Versión anterior"]')).toBeNull()
    fireEvent.click(headerButton("Comparar con la versión anterior")!)
    await flush()

    expect(compareReviews).toHaveBeenCalledWith("revision-1", "revision-2")
    expect(getReview).toHaveBeenCalledWith("revision-1")
    expect(container.querySelector('[aria-label="Versión anterior"]')).not.toBeNull()
    expect(container.querySelector('[aria-label="Versión actual"]')).not.toBeNull()
    expect(container.querySelectorAll("[data-changed]")).toHaveLength(1)
    fireEvent.click(headerButton("Resaltar cambios")!)
    await flush()
    expect(container.querySelectorAll("[data-changed]")).toHaveLength(0)
    fireEvent.click(headerButton("Resaltar cambios")!)
    await flush()
    expect(container.querySelectorAll("[data-changed]")).toHaveLength(1)

    fireEvent.click(headerButton("Comparar con la versión anterior")!)
    await flush()
    expect(container.querySelector('[aria-label="Versión anterior"]')).toBeNull()
  })

  it("con el sílabo devuelto al docente no ofrece comparar, porque no hay una versión nueva que revisar", async () => {
    const returned = detail()
    returned.syllabus = { ...returned.syllabus, state: "correccion_solicitada", stage: null }
    returned.revision = { ...returned.revision, id: "revision-2", number: 2 }
    returned.history = [...returned.history, { id: "revision-2", number: 2, submitted_at: "2026-09-20T10:00:00Z", submitted_by: "Docente Demo", approved_at: null }]
    vi.mocked(getReview).mockResolvedValue(returned)
    const { container } = await mountPage()

    expect(container.querySelector('[aria-label="Historial"]')).not.toBeNull()
    expect(headerButton("Comparar con la versión anterior")).toBeUndefined()
  })

  it("con un solo envío no ofrece comparar", async () => {
    vi.mocked(getReview).mockResolvedValue(detail())
    await mountPage()

    expect(headerButton("Comparar con la versión anterior")).toBeUndefined()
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
    expect(container.textContent).toContain("Contenido enviado")
  })

  it("muestra el sílabo como el documento final", async () => {
    vi.mocked(getReview).mockResolvedValue(detail())
    const { container } = await mountPage()

    const preview = container.querySelector<HTMLElement>('[aria-label="Vista previa del sílabo"]')!
    expect(preview.textContent).toContain("PROGRAMA DE ASIGNATURA (SÍLABO)")
    expect(preview.textContent).toContain("Contenido enviado")
    expect(preview.textContent).toContain("Contenido heredado")
    expect(preview.querySelector(".free-text-table")!.textContent).toContain("Semana 1")
    expect(preview.textContent).toContain("FACULTAD: Ciencias")
    expect(preview.textContent).toContain("Texto institucional")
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
    expect(navigation.replace).toHaveBeenCalledWith("/coordinacion/revisiones")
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
