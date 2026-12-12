import { fireEvent } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getMallas, getScheduledSubjects, type ScheduledSubjects } from "@/api/career-academics"
import { getSession } from "@/api/session"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"
import CoordinationCareerProjectPage, { AdminCareerProjectPending } from "./CoordinationCareerProjectPage"

const panel = vi.hoisted(() => ({ uploadOpen: undefined as boolean | undefined }))
const bank = vi.hoisted(() => ({ props: null as null | { careerId: string | null; lockReason: string | null; addOpen?: boolean } }))

vi.mock("next/navigation", () => import("@/test/nextNavigation"))
vi.mock("@/api/career-academics", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/api/career-academics")>()),
  getScheduledSubjects: vi.fn(),
  getMallas: vi.fn(),
}))
vi.mock("@/api/session", () => ({ getSession: vi.fn() }))
vi.mock("@/components/domain/academic/SupportDocumentsPanel", () => ({
  SupportDocumentsPanel: ({ uploadOpen }: { uploadOpen?: boolean }) => {
    panel.uploadOpen = uploadOpen
    return <div data-testid="support-documents" />
  },
}))
vi.mock("@/components/domain/academic/OptionBankPanel", () => ({
  OptionBankPanel: (props: NonNullable<typeof bank.props>) => {
    bank.props = props
    return <div data-testid="option-bank" />
  },
  OptionBankSkeleton: () => <div data-skeleton="option-bank" />,
}))
vi.mock("@/components/domain/ProcessLockAlert", () => ({ ProcessLockAlert: ({ message, hideAction }: { message?: string; hideAction?: boolean }) => <div data-testid="process-lock" data-action={hideAction ? "no" : "yes"}>{message}</div> }))

const CLOSED = "El proyecto de carrera no se puede editar con el proceso de sílabos finalizado."
const PAUSED = "Administración pausó el proceso de sílabos. Podrá editar el proyecto de carrera cuando lo reanude."
const scheduled = (career: Record<string, unknown> = {}) =>
  ({ career: { name: "Software", lock_reason: null, lock: null, profile_lock_reason: null, ...career }, options: { activeSubjects: [{ id: "m1", nombre: "Programación Básica", ciclo: 1 }] } }) as unknown as ScheduledSubjects
const tabNames = (): string[] => [...document.querySelectorAll('[role="tab"]')].map((tab) => tab.textContent ?? "")
const pressTab = async (name: string): Promise<void> => {
  fireEvent.mouseDown([...document.querySelectorAll('[role="tab"]')].find((item) => item.textContent === name)!, { button: 0 })
  await flush()
}
const pageButton = (text: string) => [...document.querySelectorAll("button")].find((item) => item.textContent?.trim() === text)
const press = async (element: Element | null | undefined): Promise<void> => {
  fireEvent.click(element!)
  await flush()
}
const mountPage = async () => {
  const view = renderWithProviders(<CoordinationCareerProjectPage />)
  await flush()
  return view
}

describe("Proyecto de carrera", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    navigation.reset("/coordinacion/proyecto-carrera")
    panel.uploadOpen = undefined
    bank.props = null
    vi.mocked(getSession).mockResolvedValue({ active_role: { code: "coordinador", career_id: "carrera-1" } } as never)
    vi.mocked(getScheduledSubjects).mockResolvedValue(scheduled())
  })

  it("abre el banco de opciones de la carrera, sin materias ni «Llenar un campo»", async () => {
    await mountPage()

    expect(tabNames()).toEqual(["Banco de opciones", "Documentos de apoyo"])
    expect(document.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe("Banco de opciones")
    expect(document.querySelector('[data-testid="option-bank"]')).not.toBeNull()
    expect(bank.props).toMatchObject({ careerId: null, lockReason: null })
    expect(document.querySelector('[data-tour="page-header"] h1')?.textContent).toBe("Banco de opciones")
    expect(navigation.replace).toHaveBeenLastCalledWith("/coordinacion/proyecto-carrera?tab=banco-de-opciones")
    expect(document.body.textContent).not.toContain("Programación Básica")
    expect(document.body.textContent).not.toContain("Llenar un campo")
    expect(document.querySelector('[data-tour="malla-selector"]')).toBeNull()
    expect(getMallas).not.toHaveBeenCalled()
  })

  it("«Agregar opciones» abre la ventana del banco", async () => {
    await mountPage()
    expect(bank.props?.addOpen).toBe(false)

    await press(pageButton("Agregar opciones"))

    expect(bank.props?.addOpen).toBe(true)
  })

  it.each([
    ["con el proceso finalizado", CLOSED],
    ["con la pausa de Administración", PAUSED],
  ])("%s muestra el banco en solo lectura con el motivo y sin «Agregar opciones»", async (_case, reason) => {
    vi.mocked(getScheduledSubjects).mockResolvedValue(scheduled({ profile_lock_reason: reason }))
    await mountPage()

    expect(document.querySelector('[data-testid="process-lock"]')?.textContent).toBe(reason)
    expect(document.querySelector('[data-testid="process-lock"]')?.getAttribute("data-action")).toBe("no")
    expect(bank.props?.lockReason).toBe(reason)
    expect(pageButton("Agregar opciones")).toBeUndefined()
  })

  it("sin bloqueo del proyecto deja agregar aunque la malla esté bloqueada", async () => {
    vi.mocked(getScheduledSubjects).mockResolvedValue(scheduled({ lock_reason: "Proceso de sílabos en pausa", lock: { scope: "convocation" } }))
    await mountPage()

    expect(document.querySelector('[data-testid="process-lock"]')).toBeNull()
    expect(pageButton("Agregar opciones")).not.toBeUndefined()
  })

  it("los documentos de apoyo son una pestaña con su propio botón para subir y sin el aviso de edición bloqueada", async () => {
    vi.mocked(getScheduledSubjects).mockResolvedValue(scheduled({ profile_lock_reason: CLOSED }))
    await mountPage()
    expect(document.querySelector('[data-testid="process-lock"]')).not.toBeNull()
    expect(pageButton("Subir documento")).toBeUndefined()

    await pressTab("Documentos de apoyo")

    expect(pageButton("Subir documento")).not.toBeUndefined()
    expect(document.querySelector('[data-testid="process-lock"]')).toBeNull()
    expect(document.querySelector('[data-testid="support-documents"]')).not.toBeNull()
    expect(navigation.replace).toHaveBeenLastCalledWith("/coordinacion/proyecto-carrera?tab=documentos")
    await press(pageButton("Subir documento"))
    expect(panel.uploadOpen).toBe(true)

    await pressTab("Banco de opciones")
    expect(navigation.replace).toHaveBeenLastCalledWith("/coordinacion/proyecto-carrera?tab=banco-de-opciones")
    expect(document.querySelector('[data-tour="page-header"] h1')?.textContent).toBe("Banco de opciones")
    expect(document.querySelector('[data-testid="option-bank"]')).not.toBeNull()
  })

  it("con ?tab=banco-de-opciones abre el banco sin volver a cambiar la dirección", async () => {
    navigation.reset("/coordinacion/proyecto-carrera?tab=banco-de-opciones")
    await mountPage()

    expect(document.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe("Banco de opciones")
    expect(navigation.replace).not.toHaveBeenCalled()
  })

  it("abre directamente la pestaña de documentos con ?tab=documentos", async () => {
    navigation.reset("/coordinacion/proyecto-carrera?tab=documentos")
    await mountPage()

    expect(document.querySelector('[data-testid="support-documents"]')).not.toBeNull()
    expect(pageButton("Subir documento")).not.toBeUndefined()
  })

  it("si no se puede leer el proyecto ofrece reintentar y después muestra el banco", async () => {
    vi.mocked(getScheduledSubjects).mockRejectedValueOnce(new Error("sin conexión"))
    await mountPage()
    expect(document.body.textContent).toContain("No se pudo cargar el proyecto de carrera")
    expect(document.querySelector('[data-testid="option-bank"]')).toBeNull()

    await press(pageButton("Reintentar"))
    await flush()
    expect(document.querySelector('[data-testid="option-bank"]')).not.toBeNull()
  })

  it("la pantalla de Administración que busca la carrera anticipa la tabla del banco", () => {
    renderWithProviders(<AdminCareerProjectPending careerCode="RED" error={null} onRetry={() => undefined} />)

    expect(document.querySelector('[data-skeleton="malla-selector"]')).toBeNull()
    expect(document.querySelector('[data-skeleton="option-bank"]')).not.toBeNull()
  })
})

describe("Proyecto de carrera elegido por Administración", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    bank.props = null
    navigation.reset("/admin/carreras/RED/proyecto-carrera")
    vi.mocked(getScheduledSubjects).mockResolvedValue(scheduled({ name: "Redes" }))
  })

  it("muestra el banco de la carrera indicada, sin pestañas ni documentos de apoyo", async () => {
    renderWithProviders(<CoordinationCareerProjectPage adminCareer={{ id: "carrera-9", code: "RED" }} />)
    await flush()

    expect(getSession).not.toHaveBeenCalled()
    expect(getScheduledSubjects).toHaveBeenCalledWith("carrera-9")
    expect(document.querySelector('[data-tour="page-header"]')!.textContent).toContain("Proyecto de Redes")
    expect(bank.props).toMatchObject({ careerId: "carrera-9", lockReason: null })
    expect(tabNames().filter((name) => name === "Documentos de apoyo" || name === "Banco de opciones")).toEqual([])
    expect(document.querySelector('[data-testid="support-documents"]')).toBeNull()

    await press(pageButton("Agregar opciones"))
    expect(bank.props?.addOpen).toBe(true)
  })

  it("con el proceso bloqueado también la ve en solo lectura", async () => {
    vi.mocked(getScheduledSubjects).mockResolvedValue(scheduled({ name: "Redes", profile_lock_reason: CLOSED }))
    renderWithProviders(<CoordinationCareerProjectPage adminCareer={{ id: "carrera-9", code: "RED" }} />)
    await flush()

    expect(bank.props?.lockReason).toBe(CLOSED)
    expect(pageButton("Agregar opciones")).toBeUndefined()
  })
})
