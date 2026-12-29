import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client"
import { commentLibraryReview, getLibraryReview, getLibraryReviewPdf, verifyLibraryReview, type LibraryReviewDetail } from "@/api/library"
import { DIALOG_EXIT_MS } from "@/lib/dialogExit"
import { trackNavigation } from "@/lib/goBack"
import { makeTestP12 } from "@/lib/signature/testCertificate"
import LibraryReviewDetailPage from "./LibraryReviewDetailPage"
import { navigation } from "@/test/nextNavigation"
import { formFailures, shownFailure } from "@/test/formFailures"
import { NotFoundBoundary } from "@/test/notFoundBoundary"
import { flush, renderWithProviders } from "@/test/render"
import { confirmSignatureDialog, fillSignatureDialog } from "@/test/signatureDialog"

const { route, toastSuccess, approvedRevisionPdf } = vi.hoisted(() => ({
  route: { params: { revision: "revision-2" } as Record<string, string> },
  toastSuccess: vi.fn(),
  approvedRevisionPdf: vi.fn(),
}))

vi.mock("next/navigation", async () => ({ ...(await import("@/test/nextNavigation")), useParams: () => route.params }))
vi.mock("@/api/library", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/library")>()),
  getLibraryReview: vi.fn(),
  commentLibraryReview: vi.fn(),
  verifyLibraryReview: vi.fn(),
  getLibraryReviewPdf: vi.fn(),
}))
vi.mock("@/lib/openPdf", () => ({ approvedRevisionPdf }))
vi.mock("@/lib/toast", () => ({ toast: { success: toastSuccess, error: vi.fn(), info: vi.fn() } }))

const detail = (overrides: Partial<LibraryReviewDetail> = {}): LibraryReviewDetail => ({
  revision_id: "revision-2",
  syllabus_id: "syllabus-1",
  subject: "Arquitectura de Software",
  code: "SW-601",
  career: "Software",
  period: "2026-2027",
  parallels: ["A"],
  teachers: ["Docente Demo"],
  revision_number: 2,
  sent_at: "2026-09-28T10:00:00-05:00",
  sent_by: "Docente Demo",
  state: "pendiente",
  outcome: null,
  syllabus_state: "en_revision",
  estado_visible: "en_biblioteca",
  responsable: "biblioteca",
  pendiente_de_mi: true,
  proceso_disponibilidad: "disponible",
  can_comment: true,
  can_verify: true,
  signing_statement: "silabos-ueb|silabo:syllabus-1|accion:aprobacion_biblioteca|huella:abc",
  signatures: [],
  verified_at: null,
  verified_by: null,
  presentation: { appearance: {}, title: "PROGRAMA DE ASIGNATURA (SÍLABO)", logos: { institution: "/ueb.png", faculty: "/facultad.png" } } as unknown as LibraryReviewDetail["presentation"],
  template_variables: {},
  sections: [{
    key: "bibliografia",
    title: "Bibliografía",
    fields: [{ key: "basica", label: "Bibliografía básica", quien_llena: "docente", value: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Sommerville, Ingeniería de software, 10.ª ed" }] }] } }],
  }],
  comments: [],
  comment_reasons: [
    { code: "libro_no_disponible", label: "El libro no está disponible en biblioteca" },
    { code: "codigo_incorrecto", label: "El código del libro es incorrecto" },
  ],
  ...overrides,
}) as LibraryReviewDetail


const mountPage = async () => {
  const view = renderWithProviders(<LibraryReviewDetailPage />)
  await flush()
  return view
}

const headerButton = (name: string): HTMLButtonElement | undefined =>
  [...document.querySelectorAll<HTMLButtonElement>("header button")].find((button) => button.textContent === name)
const openReturn = async (): Promise<void> => {
  fireEvent.click(headerButton("Solicitar corrección")!)
  await flush()
}
const reasonBoxes = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('#library-comment-form [role="checkbox"]')]
const tickAll = async (): Promise<void> => {
  for (const box of reasonBoxes()) fireEvent.click(box)
  await flush()
}
const submitReturn = async (): Promise<void> => {
  fireEvent.submit(document.querySelector<HTMLFormElement>("#library-comment-form")!)
  await flush()
}

const simulateExitAnimation = (): void => {
  const style = document.createElement("style")
  style.dataset.exit = ""
  style.textContent = '[data-state="closed"] { animation-name: exit; }'
  document.head.append(style)
}

describe("LibraryReviewDetailPage", () => {
  beforeEach(() => {
    document.head.querySelectorAll("style[data-exit]").forEach((style) => style.remove())
    navigation.reset("/biblioteca/revision/cola/revision-2")
    vi.mocked(getLibraryReview).mockReset()
    vi.mocked(commentLibraryReview).mockReset()
    vi.mocked(verifyLibraryReview).mockReset()
    toastSuccess.mockReset()
  })
  afterEach(() => {
    trackNavigation("/", null)
    cleanup()
    document.body.innerHTML = ""
  })

  it("bajo el título van el estado y, debajo, el historial, no la carrera", async () => {
    vi.mocked(getLibraryReview).mockResolvedValue({ review: { ...detail(), timeline: [{ kind: "aprobado", at: "2026-09-17T10:00:00Z", revision_number: 1 }, { kind: "enviado", at: "2026-09-16T10:00:00Z", revision_number: 1 }] } })
    await mountPage()

    const lines = [...document.querySelectorAll("header p")].map((item) => item.textContent)
    expect(lines).toEqual([expect.stringMatching(/^Estado:/), "Historial:2 movimientos"])
    expect(lines).not.toContain("Software")
  })

  it("con el plazo vencido, «Solicitar corrección» explica que falta una prórroga y no abre los motivos; firmar sigue igual", async () => {
    const late = { ...detail(), deadline_passed: true, assigned_to_other: true, responsible: "Rosa" }
    vi.mocked(getLibraryReview).mockResolvedValue({ review: late })
    await mountPage()
    await openReturn()

    expect(document.querySelector('[role="dialog"]')!.textContent).toContain("El plazo de entrega venció. Para pedir una corrección, Administración debe prorrogarlo")
    expect(document.querySelector("#library-comment-form")).toBeNull()
    expect(headerButton("Firmar bibliografía")).toBeDefined()
  })

  it("muestra la bibliografía en las tablas de la web y no en las del documento", async () => {
    const cell = (type: string, text: string) => ({ type, attrs: type === "tableHeader" ? { backgroundColor: "#C3D4EA" } : {}, content: [{ type: "paragraph", content: text ? [{ type: "text", text }] : [] }] })
    const table = {
      type: "doc",
      content: [{ type: "table", content: [
        { type: "tableRow", content: [cell("tableHeader", "Título"), cell("tableHeader", "ISBN")] },
        { type: "tableRow", content: [cell("tableCell", "Álgebra lineal"), cell("tableCell", "")] },
      ] }],
    }
    vi.mocked(getLibraryReview).mockResolvedValue({ review: detail({ sections: [{ key: "bibliografia", title: "Bibliografía", fields: [{ key: "basica", label: "Básica", quien_llena: "docente", value: table }] }] as unknown as LibraryReviewDetail["sections"] }) })
    await mountPage()

    const rendered = document.querySelector('[aria-label="Bibliografía"] table')!
    expect(rendered.getAttribute("data-slot")).toBe("table")
    expect(rendered.getAttribute("aria-label")).toBe("Básica")
    expect(document.querySelector(".free-text-table")).toBeNull()
    expect([...rendered.querySelectorAll('thead [data-slot="table-head"]')].map((head) => head.textContent)).toEqual(["Título", "ISBN"])
    const cells = [...rendered.querySelectorAll<HTMLElement>('tbody [data-slot="table-cell"]')]
    expect(cells.map((item) => item.textContent)).toEqual(["Álgebra lineal", "—"])
    expect(rendered.querySelector("[style]")).toBeNull()
  })

  it("muestra la asignatura, la carrera (sin el docente) y la bibliografía, con el botón «Ver PDF»", async () => {
    vi.mocked(getLibraryReview).mockResolvedValue({ review: detail() })
    const { container } = await mountPage()

    expect(getLibraryReview).toHaveBeenCalledWith("revision-2")
    const text = container.textContent
    expect(text).toContain("Arquitectura de Software")
    expect(text).toContain("Software")
    expect(text).not.toContain("Docente Demo")
    expect(headerButton("Ver PDF")).toBeDefined()
    expect(text).toContain("Bibliografía básica")
    expect(text).toContain("Sommerville, Ingeniería de software")
    expect(text).not.toContain("Revisión 2")
    expect(text).not.toContain("Enviado por")
    expect(text).not.toContain("Por revisar")
    expect(headerButton("Solicitar corrección")).toBeDefined()
    expect(headerButton("Firmar bibliografía")).toBeDefined()
    expect(headerButton("Aprobar bibliografía")).toBeUndefined()
  })

  it("firma la bibliografía que Coordinación ya aprobó y deja la firma final al docente", async () => {
    vi.mocked(getLibraryReview)
      .mockResolvedValueOnce({ review: detail() })
      .mockResolvedValueOnce({ review: detail({ state: "atendido", outcome: "firmado", can_verify: false, can_comment: false, signing_statement: null }) })
    vi.mocked(verifyLibraryReview).mockResolvedValue({ message: "Bibliografía firmada. Queda pendiente la firma del docente." })
    await mountPage()

    fireEvent.click(headerButton("Firmar bibliografía")!)
    await flush()
    expect(verifyLibraryReview).not.toHaveBeenCalled()
    await fillSignatureDialog(makeTestP12("BIBLIOTECA DEMO", "clave"), "clave")
    await confirmSignatureDialog()

    expect(verifyLibraryReview).toHaveBeenCalledWith("revision-2", {
      statement: "silabos-ueb|silabo:syllabus-1|accion:aprobacion_biblioteca|huella:abc",
      cms: expect.stringMatching(/^[A-Za-z0-9+/]+=*$/),
    }, expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/))
    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith("/biblioteca/revision/cola"))
    expect(toastSuccess).toHaveBeenCalledWith("Bibliografía firmada. Queda pendiente la firma del docente.")
    expect(toastSuccess.mock.invocationCallOrder[0]).toBeGreaterThan(vi.mocked(navigation.replace).mock.invocationCallOrder[0]!)
  })

  it("si Biblioteca ya firmó el sílabo, aprueba la bibliografía sin volver a firmar", async () => {
    vi.mocked(getLibraryReview).mockResolvedValue({ review: detail({ signing_statement: null }) })
    vi.mocked(verifyLibraryReview).mockResolvedValue({ message: "Bibliografía firmada. Queda pendiente la firma del docente." })
    await mountPage()

    expect(headerButton("Firmar bibliografía")).toBeUndefined()
    fireEvent.click(headerButton("Aprobar bibliografía")!)
    await flush()
    expect(verifyLibraryReview).not.toHaveBeenCalled()
    expect(screen.getByText("Fecha de verificación")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Aprobar" }))
    await flush()

    expect(verifyLibraryReview).toHaveBeenCalledWith("revision-2", null, expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/))
    expect(toastSuccess).toHaveBeenCalledWith("Bibliografía firmada. Queda pendiente la firma del docente.")
    expect(navigation.replace).toHaveBeenCalledWith("/biblioteca/revision/cola")
  })

  it("con «Otro motivo» pide escribirlo y lo envía junto a los motivos marcados", async () => {
    vi.mocked(getLibraryReview).mockResolvedValue({ review: detail({
      comment_reasons: [
        { code: "libro_no_disponible", label: "El libro no está disponible en biblioteca" },
        { code: "otro", label: "Otro motivo" },
      ],
    }) })
    vi.mocked(commentLibraryReview).mockResolvedValue({ message: "Corrección solicitada" })
    await mountPage()

    await openReturn()
    await tickAll()
    await submitReturn()
    expect(document.body.textContent).toContain("Escriba el otro motivo (mínimo 5 caracteres)")
    expect(commentLibraryReview).not.toHaveBeenCalled()

    fireEvent.change(document.querySelector<HTMLTextAreaElement>("#library-other-reason")!, { target: { value: "Falta la 3.ª edición de Pressman" } })
    await flush()
    await submitReturn()

    expect(commentLibraryReview).toHaveBeenCalledWith("revision-2", {
      reasons: ["libro_no_disponible", "otro"],
      other: "Falta la 3.ª edición de Pressman",
    })
  })

  it("devuelve el sílabo con los motivos marcados", async () => {
    vi.mocked(getLibraryReview)
      .mockResolvedValueOnce({ review: detail() })
      .mockResolvedValueOnce({ review: detail({ state: "atendido", outcome: "devuelto", can_comment: false, can_verify: false }) })
    vi.mocked(commentLibraryReview).mockResolvedValue({ message: "Corrección solicitada" })
    await mountPage()

    await openReturn()
    await tickAll()
    await submitReturn()

    expect(commentLibraryReview).toHaveBeenCalledWith("revision-2", {
      reasons: ["libro_no_disponible", "codigo_incorrecto"],
    })
    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith("/biblioteca/revision/cola"))
    expect(toastSuccess).toHaveBeenCalledWith("Corrección solicitada")
  })

  it.each([...formFailures("No se pudo solicitar la corrección. Inténtelo de nuevo").slice(0, 2), ["el rechazo llega sin texto", new ApiError("", 403), "No se pudo solicitar la corrección. Inténtelo de nuevo"]])(
    "si %s al devolver, la ventana lo dice y conserva los motivos",
    async (_, reason, message) => {
      vi.mocked(getLibraryReview).mockResolvedValue({ review: detail() })
      vi.mocked(commentLibraryReview).mockRejectedValue(reason)
      await mountPage()
      await openReturn()
      await tickAll()
      await submitReturn()

      expect(shownFailure()).toBe(message)
      expect(reasonBoxes().filter((box) => box.getAttribute("aria-checked") === "true")).toHaveLength(2)
      expect(document.querySelector<HTMLElement>('[role="dialog"]')!.dataset.state).toBe("open")
    },
  )

  it("solo ofrece el PDF, sin el ícono «Ver sílabo»", async () => {
    vi.mocked(getLibraryReview).mockResolvedValue({ review: detail() })
    const { container } = await mountPage()

    expect(container.querySelector('button[aria-label="Ver sílabo"]')).toBeNull()
  })

  it("si otro bibliotecario revisó el sílabo antes, avisa quién lo atiende y pide confirmar antes de actuar", async () => {
    vi.mocked(getLibraryReview).mockResolvedValue({ review: detail({ assigned_to_other: true, responsible: "Bibliotecaria Ana" }) })
    const { container } = await mountPage()

    expect(container.textContent).toContain("A cargo de Bibliotecaria Ana, responsable de la revisión anterior")
    fireEvent.click(headerButton("Solicitar corrección")!)
    await flush()
    expect(document.body.textContent).toContain("¿Desea continuar usted con la revisión?")
    expect(document.body.querySelector("#library-comment-form")).toBeNull()

    fireEvent.click([...document.body.querySelectorAll("button")].find((button) => button.textContent?.trim() === "Continuar")!)
    await flush()
    expect(document.body.querySelector("#library-comment-form")).not.toBeNull()
  })

  it("no devuelve sin motivos y lo dice al enviar", async () => {
    vi.mocked(getLibraryReview).mockResolvedValue({ review: detail() })
    await mountPage()

    await openReturn()
    expect(document.querySelector<HTMLButtonElement>('#library-comment-form button[type="submit"]')!.disabled).toBe(false)
    await submitReturn()

    expect(document.body.textContent).toContain("Elija al menos un libro o un motivo")
    expect(commentLibraryReview).not.toHaveBeenCalled()
  })

  const withBooks = (): Partial<LibraryReviewDetail> => {
    const block = (...titulos: string[]) => ({
      type: "doc",
      content: [{ type: "documentBlock", attrs: { kind: "bibliografia", props: [], value: { libros: titulos.map((titulo) => ({ autor: "Autor de prueba", titulo })) } } }],
    })
    return {
      sections: [{
        key: "bibliografia",
        title: "Bibliografía",
        fields: [
          { key: "bibliografia", label: "Básica", quien_llena: "docente", value: block("Álgebra lineal", "Cálculo") },
          { key: "bibliografia_complementaria", label: "Complementaria", quien_llena: "docente", value: block("Ejercicios") },
        ],
      }] as unknown as LibraryReviewDetail["sections"],
      comment_reasons: [
        { code: "isbn_incorrecto", label: "El ISBN es incorrecto" },
        { code: "otro", label: "Otro motivo" },
      ],
    }
  }
  const click = async (id: string): Promise<void> => {
    fireEvent.click(document.getElementById(id)!)
    await flush()
  }

  it("lista cada libro de Básica y Complementaria y devuelve el libro marcado con sus motivos", async () => {
    vi.mocked(getLibraryReview).mockResolvedValue({ review: detail(withBooks()) })
    vi.mocked(commentLibraryReview).mockResolvedValue({ message: "Corrección solicitada" })
    await mountPage()
    await openReturn()

    const form = document.querySelector("#library-comment-form")!
    expect(form.textContent).toContain("Básica")
    expect(form.textContent).toContain("1. Álgebra lineal")
    expect(form.textContent).toContain("2. Cálculo")
    expect(form.textContent).toContain("Complementaria")
    expect(form.textContent).toContain("1. Ejercicios")
    expect(document.getElementById("library-book-bibliografia-1-isbn_incorrecto")).toBeNull()
    expect(document.getElementById("library-reason-isbn_incorrecto")).toBeNull()
    expect(document.getElementById("library-reason-otro")).toBeNull()
    expect(form.textContent).not.toContain("Otro problema")

    await click("library-book-bibliografia-1")
    await click("library-book-bibliografia-1-isbn_incorrecto")
    await click("library-book-bibliografia-1-otro")
    fireEvent.change(document.querySelector<HTMLTextAreaElement>("#library-book-bibliografia-1-other")!, { target: { value: "Falta la editorial" } })
    await flush()
    await submitReturn()

    expect(commentLibraryReview).toHaveBeenCalledWith("revision-2", {
      reasons: [],
      books: [{ field: "bibliografia", index: 1, reasons: ["isbn_incorrecto", "otro"], other: "Falta la editorial" }],
    })
    await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith("/biblioteca/revision/cola"))
  })

  it("con libros en la bibliografía pide marcar al menos uno", async () => {
    vi.mocked(getLibraryReview).mockResolvedValue({ review: detail(withBooks()) })
    await mountPage()
    await openReturn()
    await submitReturn()

    expect(document.body.textContent).toContain("Elija al menos un libro")
    expect(document.body.textContent).not.toContain("o un motivo")
    expect(commentLibraryReview).not.toHaveBeenCalled()
  })

  it("un libro sin título se reconoce por su autor, año y editorial", async () => {
    const review = detail(withBooks())
    const book = (review.sections[0]!.fields[0] as unknown as { value: { content: { attrs: { value: { libros: Record<string, string>[] } } }[] } }).value.content[0]!.attrs.value.libros
    book[0] = { autor: "Young, Barbara", titulo: "", anio: "1996", editorial: "Elsevier" }
    vi.mocked(getLibraryReview).mockResolvedValue({ review })
    await mountPage()
    await openReturn()

    expect(document.querySelector('label[for="library-book-bibliografia-0"]')!.textContent).toBe("1. Sin título · Young, Barbara · 1996 · Elsevier")
  })

  it("pide al menos un motivo para el libro marcado", async () => {
    vi.mocked(getLibraryReview).mockResolvedValue({ review: detail(withBooks()) })
    await mountPage()
    await openReturn()

    await click("library-book-bibliografia_complementaria-0")
    await submitReturn()

    expect(document.body.textContent).toContain("Elija al menos un motivo para este libro")
    expect(commentLibraryReview).not.toHaveBeenCalled()
  })

  it("si la revisión ya no existe muestra 404", async () => {
    const silent = vi.spyOn(console, "error").mockImplementation(() => undefined)
    vi.mocked(getLibraryReview).mockRejectedValue(new ApiError("No se encontró el registro.", 404))
    const { container } = renderWithProviders(<NotFoundBoundary><LibraryReviewDetailPage /></NotFoundBoundary>)
    await flush(5)

    expect(container.querySelector('[data-testid="not-found"]')).not.toBeNull()
    expect(container.textContent).not.toContain("No se encontró el registro")
    silent.mockRestore()
  })

  it("distingue un fallo inicial de carga y permite reintentar", async () => {
    vi.mocked(getLibraryReview).mockRejectedValueOnce(new ApiError("Revisión no disponible", 503))
    const { container } = await mountPage()

    expect(container.textContent).toContain("Revisión no disponible")
    expect(screen.getByRole("button", { name: "Volver a revisiones" })).toBeInTheDocument()
    vi.mocked(getLibraryReview).mockResolvedValueOnce({ review: detail() })
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }))
    await flush()

    expect(getLibraryReview).toHaveBeenCalledTimes(2)
    expect(container.textContent).toContain("Bibliografía básica")
  })

  it("con el sílabo aprobado y su PDF aún sin preparar muestra el documento completo, sin botón «Ver PDF»", async () => {
    approvedRevisionPdf.mockRejectedValue(new ApiError("El PDF aún no está listo", 404))
    vi.mocked(getLibraryReview).mockResolvedValue({ review: detail({ state: "firmado", outcome: "firmado", verified_at: "2026-10-01T10:00:00Z", verified_by: "Bibliotecario Demo", syllabus_state: "aprobado", estado_visible: "aprobado", pendiente_de_mi: false, approved_at: "2026-10-02T10:00:00Z", approved_document: { revision_id: "revision-3", approved_at: "2026-10-02T10:00:00Z", template_variables: {}, sections: [{ key: "datos", title: "Descripción de la asignatura", orientation: "portrait", fields: [{ id: "descripcion", key: "descripcion", label: "Descripción", quien_llena: "carrera", value: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Contenido de todo el sílabo" }] }] } }] }] }, can_comment: false, can_verify: false, signing_statement: null }) })
    await mountPage()

    expect(headerButton("Ver PDF")).toBeUndefined()
    expect(document.querySelector('[aria-label="Vista previa del sílabo"]')!.textContent).toContain("Contenido de todo el sílabo")
    expect(document.querySelector('article[aria-label="Bibliografía"]')).toBeNull()
    expect(document.querySelector("h1")!.parentElement!.textContent).toContain("Aprobado")
  })

  it("con el sílabo aprobado muestra el PDF real del documento en el visor de PDF.js, con su barra para imprimir y sin botón de descargar", async () => {
    approvedRevisionPdf.mockResolvedValue(new Blob(["%PDF-1.4"], { type: "application/pdf" }))
    vi.mocked(getLibraryReview).mockResolvedValue({ review: detail({ state: "firmado", outcome: "firmado", verified_at: "2026-10-01T10:00:00Z", verified_by: "Bibliotecario Demo", syllabus_state: "aprobado", estado_visible: "aprobado", pendiente_de_mi: false, approved_at: "2026-10-02T10:00:00Z", approved_document: { revision_id: "revision-3", sections: [] } } as never) })
    await mountPage()
    await waitFor(() => expect(document.querySelector('iframe[title="Documento del sílabo"]')).not.toBeNull())

    expect(approvedRevisionPdf).toHaveBeenCalledWith("revision-3")
    expect(document.querySelector('iframe[title="Documento del sílabo"]')!.getAttribute("src")).toBe("/pdfjs/web/viewer.html")
    expect(document.querySelector('[aria-label="Vista previa del sílabo"]')).toBeNull()
  })

  it("con el sílabo aprobado, «Descargar» en la cabecera baja el PDF aprobado; antes de eso no hay descarga", async () => {
    approvedRevisionPdf.mockResolvedValue(new Blob(["%PDF-1.4"], { type: "application/pdf" }))
    vi.mocked(getLibraryReview).mockResolvedValue({ review: detail({ state: "firmado", outcome: "firmado", verified_at: "2026-10-01T10:00:00Z", verified_by: "Bibliotecario Demo", syllabus_state: "aprobado", estado_visible: "aprobado", pendiente_de_mi: false, approved_at: "2026-10-02T10:00:00Z", approved_document: { revision_id: "revision-3", sections: [] } } as never) })
    const saved: string[] = []
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      saved.push(this.download)
    })
    URL.createObjectURL = vi.fn(() => "blob:pdf")
    URL.revokeObjectURL = vi.fn()
    await mountPage()

    fireEvent.click(headerButton("Descargar")!)
    await flush()
    expect(saved).toEqual([expect.stringMatching(/^Sílabo .+\.pdf$/)])
    anchorClick.mockRestore()
    cleanup()

    vi.mocked(getLibraryReview).mockResolvedValue({ review: detail() })
    await mountPage()
    expect(headerButton("Descargar")).toBeUndefined()
  })

  it("firmado por Biblioteca pero sin la firma final del docente ofrece «Ver PDF» y dice que falta esa firma", async () => {
    vi.mocked(getLibraryReview).mockResolvedValue({ review: detail({ state: "atendido", outcome: "firmado", verified_at: "2026-10-01T10:00:00Z", verified_by: "Bibliotecario Demo", estado_visible: "pendiente_firma_docente", pendiente_de_mi: false, approved_at: null, can_comment: false, can_verify: false, signing_statement: null, review_stage: "docente" }) })
    await mountPage()

    expect(headerButton("Ver PDF")).toBeDefined()
    expect(document.querySelector("header")!.textContent).toContain("Estado:Pendiente de firma docente")
    expect(document.body.textContent).not.toContain("En revisión")
    expect(document.body.textContent).not.toContain("Pendiente de usted")
    expect(document.querySelector('[aria-label="Vista previa del sílabo"]')).toBeNull()
  })

  it("«Ver PDF» cambia la bibliografía por el PDF de la revisión, dentro de la página, y vuelve al pulsarla otra vez", async () => {
    vi.mocked(getLibraryReview).mockResolvedValue({ review: detail() })
    vi.mocked(getLibraryReviewPdf).mockResolvedValue(new Blob(["%PDF-"], { type: "application/pdf" }))
    await mountPage()

    const button = headerButton("Ver PDF")!
    expect(button.getAttribute("aria-pressed")).toBe("false")
    expect(document.querySelector('[aria-label="Bibliografía"]')).not.toBeNull()
    fireEvent.click(button)
    await flush()

    expect(getLibraryReviewPdf).toHaveBeenCalledWith("revision-2")
    expect(document.querySelector('[aria-label="Vista previa del sílabo"]')).not.toBeNull()
    expect(document.querySelector('[aria-label="Bibliografía"]')).toBeNull()
    expect(document.querySelector('[aria-label="Vista previa del sílabo"]')!.closest(".max-w-396")).not.toBeNull()
    expect(headerButton("Ver PDF")!.getAttribute("aria-pressed")).toBe("true")

    fireEvent.click(headerButton("Ver PDF")!)
    await flush()
    expect(document.querySelector('[aria-label="Bibliografía"]')).not.toBeNull()
  })

  it("antes de la aprobación no muestra el cuadro de firma de Biblioteca, solo la bibliografía", async () => {
    const signature = { key: "firma_biblioteca", label: "", quien_llena: "institucional", value: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Bibliografía verificada por" }, { type: "variable", attrs: { id: "firma_biblioteca" } }] }] } }
    const base = detail()
    vi.mocked(getLibraryReview).mockResolvedValue({ review: detail({ sections: [{ ...base.sections[0]!, fields: [...base.sections[0]!.fields, signature] as LibraryReviewDetail["sections"][number]["fields"] }] }) })
    const { container } = await mountPage()

    expect(container.textContent).toContain("Sommerville, Ingeniería de software")
    expect(container.textContent).not.toContain("Bibliografía verificada por")
  })

  it("si se llegó desde el historial, el enlace de arriba vuelve al historial", async () => {
    trackNavigation("/biblioteca/revision/cola/revision-2", "/biblioteca/revision/historial?period=all")
    vi.mocked(getLibraryReview).mockResolvedValue({ review: detail() })
    const { container } = await mountPage()

    expect(container.textContent).toContain("Volver al historial")
    expect(container.textContent).not.toContain("Volver a revisiones")
  })

  it("al devolver, el diálogo se desvanece con los motivos marcados y luego vuelve a la lista", async () => {
    simulateExitAnimation()
    vi.mocked(getLibraryReview).mockResolvedValue({ review: detail() })
    vi.mocked(commentLibraryReview).mockResolvedValue({ message: "Corrección solicitada" })
    await mountPage()
    await openReturn()
    await tickAll()

    await submitReturn()

    expect(commentLibraryReview).toHaveBeenCalled()
    expect(document.querySelector<HTMLElement>('[role="dialog"]')!.dataset.state).toBe("closed")
    expect(reasonBoxes().map((box) => box.getAttribute("aria-checked"))).toEqual(["true", "true"])
    expect(navigation.replace).not.toHaveBeenCalled()
    expect(toastSuccess).not.toHaveBeenCalled()
    await new Promise((resolve) => setTimeout(resolve, DIALOG_EXIT_MS))
    await flush()
    expect(navigation.replace).toHaveBeenCalledWith("/biblioteca/revision/cola")
    expect(toastSuccess).toHaveBeenCalledWith("Corrección solicitada")
  })

  it("una revisión reemplazada por un envío más reciente muestra dónde está hoy el sílabo, sin aviso de envío más reciente", async () => {
    vi.mocked(getLibraryReview).mockResolvedValue({ review: detail({ state: "atendido", outcome: "devuelto", estado_visible: "en_coordinacion", pendiente_de_mi: false, newer_submission: true, can_comment: false, can_verify: false, signing_statement: null } as Partial<LibraryReviewDetail>) })
    const { container } = await mountPage()

    expect(container.textContent).not.toContain("envío más reciente")
    expect(document.querySelector("header")!.textContent).toContain("Estado:En coordinación")
    expect(container.textContent).not.toContain("En revisión")
    expect(container.textContent).not.toContain("En biblioteca")
  })

  it("lo devuelto al docente dice «Corrección solicitada», sin una nota que lo repita", async () => {
    vi.mocked(getLibraryReview).mockResolvedValue({ review: detail({ state: "atendido", outcome: "devuelto", syllabus_state: "correccion_solicitada", estado_visible: "correccion_biblioteca", pendiente_de_mi: false, can_comment: false, can_verify: false, signing_statement: null }) })
    await mountPage()

    expect(document.querySelector("h1")!.parentElement!.textContent).toContain("Corrección solicitada")
    expect(document.body.textContent).not.toContain("Solicitar corrección")
  })

  it("un sílabo que volvió a borrador ya no sale en la lista: su revisión se abre sin estado ni nota", async () => {
    vi.mocked(getLibraryReview).mockResolvedValue({ review: detail({ state: "atendido", outcome: "firmado", syllabus_state: "borrador", can_comment: false, can_verify: false, signing_statement: null }) })
    await mountPage()

    expect(document.querySelector("h1")!.textContent).toBe("Arquitectura de Software")
    expect(document.querySelector('[data-slot="badge"]')).toBeNull()
    expect(document.body.textContent).not.toContain("Corrección solicitada")
  })

  it("lo que Biblioteca puede firmar ahora dice «En biblioteca» y que le toca a quien mira", async () => {
    vi.mocked(getLibraryReview).mockResolvedValue({ review: detail() })
    await mountPage()

    expect(document.querySelector("header")!.textContent).toContain("Estado:En biblioteca")
    expect(document.body.textContent).not.toContain("Pendiente de firma docente")
  })

  it("la revisión vigente muestra el estado del sílabo, sin aviso de solo consulta", async () => {
    vi.mocked(getLibraryReview).mockResolvedValue({ review: detail({ state: "atendido", outcome: "firmado", estado_visible: "pendiente_firma_docente", pendiente_de_mi: false, newer_submission: false, can_comment: false, can_verify: false, signing_statement: null } as Partial<LibraryReviewDetail>) })
    const { container } = await mountPage()

    expect(container.textContent).toContain("Estado:Pendiente de firma docente")
    expect(container.textContent).not.toContain("En revisión")
    expect(container.textContent).not.toContain("solo consulta")
  })
})
