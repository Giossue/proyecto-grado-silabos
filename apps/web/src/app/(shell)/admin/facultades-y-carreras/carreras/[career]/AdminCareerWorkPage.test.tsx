import { act, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { getAcademicGovernance, type AcademicGovernance } from "@/api/academic"
import { ApiError } from "@/api/client"
import { getSession } from "@/api/session"
import { academicKeys } from "@/queries/academic"
import { NotFoundBoundary } from "@/test/notFoundBoundary"
import { createTestQueryClient, flush, renderWithProviders } from "@/test/render"
import AdminCareerWorkPage, { type AdminCareerWork } from "./AdminCareerWorkPage"

const route = vi.hoisted(() => ({ params: {} as Record<string, string> }))

vi.mock("next/navigation", async () => ({ ...(await import("@/test/nextNavigation")), useParams: () => route.params }))
vi.mock("@/api/academic", () => ({ getAcademicGovernance: vi.fn() }))
vi.mock("@/api/session", () => ({ getSession: vi.fn() }))
vi.mock("@/app/(shell)/coordinacion/malla/CoordinationAcademicStructurePage", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/app/(shell)/coordinacion/malla/CoordinationAcademicStructurePage")>()),
  CoordinationAcademicStructurePage: ({ mode, adminCareer }: { mode: string; adminCareer: { id: string; code: string } }) => (
    <p data-testid="work">{`${mode} ${adminCareer.id} ${adminCareer.code}`}</p>
  ),
}))
vi.mock("@/app/(shell)/coordinacion/proyecto-carrera/banco-de-opciones/CoordinationCareerProjectPage", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/app/(shell)/coordinacion/proyecto-carrera/banco-de-opciones/CoordinationCareerProjectPage")>()),
  default: ({ adminCareer }: { adminCareer: { id: string; code: string } }) => <p data-testid="work">{`project ${adminCareer.id} ${adminCareer.code}`}</p>,
}))

vi.mock("@/app/(shell)/coordinacion/proyecto-carrera/documentos-apoyo/CoordinationSupportDocumentsPage", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/app/(shell)/coordinacion/proyecto-carrera/documentos-apoyo/CoordinationSupportDocumentsPage")>()),
  default: ({ adminCareer }: { adminCareer: { id: string; code: string } }) => <p data-testid="work">{`documents ${adminCareer.id} ${adminCareer.code}`}</p>,
}))

vi.mock("@/components/domain/academic/CareerDataPage", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/domain/academic/CareerDataPage")>()),
  CareerDataPage: ({ career, faculties }: { career: { id: string; code: string }; faculties: unknown[] }) => <p data-testid="work">{`data ${career.id} ${career.code} ${faculties.length}`}</p>,
}))

const governance = (careers: Array<{ id: string; code: string; active?: boolean; name?: string }>) => ({ catalogs: { careers, faculties: [] } }) as unknown as AcademicGovernance
const mount = (work: AdminCareerWork, queryClient = createTestQueryClient()) =>
  renderWithProviders(<NotFoundBoundary><AdminCareerWorkPage work={work} /></NotFoundBoundary>, { queryClient })

describe("Trabajo de una carrera elegida por Administración (enlaces con código)", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    route.params = { career: "SW" }
    vi.mocked(getSession).mockResolvedValue({ active_role: { code: "administrador" } } as never)
    vi.mocked(getAcademicGovernance).mockResolvedValue(governance([{ id: "career-9", code: "SW" }, { id: "career-1", code: "RD" }]))
  })
  afterEach(() => vi.restoreAllMocks())

  it.each(["curriculum", "schedule", "teachers", "project", "documents"] as const)("%s recibe el identificador de la carrera del código", async (work) => {
    mount(work)
    await flush()
    expect(screen.getByTestId("work").textContent).toBe(`${work} career-9 SW`)
  })

  it("«Datos» recibe la carrera completa y las facultades, sin pedir nada más a la API", async () => {
    mount("data")
    await flush()
    expect(screen.getByTestId("work").textContent).toBe("data career-9 SW 0")
  })

  it("una carrera inactiva no abre su malla, materias, docentes ni proyecto: avisa y lleva a «Datos»", async () => {
    vi.mocked(getAcademicGovernance).mockResolvedValue(governance([{ id: "career-9", code: "SW", name: "Software", active: false }]))
    mount("curriculum")
    await flush()

    expect(screen.queryByTestId("work")).toBeNull()
    expect(document.body.textContent).toContain("La carrera está inactiva")
    expect(screen.getByRole("link", { name: "Ir a «Datos»" }).getAttribute("href")).toBe("/admin/facultades-y-carreras/carreras/sw/datos")
  })

  it("la dirección en minúsculas abre la carrera aunque su código esté en mayúsculas", async () => {
    route.params = { career: "sw" }
    mount("curriculum")
    await flush()
    expect(screen.getByTestId("work").textContent).toBe("curriculum career-9 sw")
  })

  it.each(["nope", "01a1c5bc-79ca-7331-8f0f-66d63f61c699"])("%s no es un código de carrera: 404", async (code) => {
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    route.params = { career: code }
    mount("curriculum")
    await flush()
    expect(screen.getByTestId("not-found")).toBeInTheDocument()
  })

  it.each([
    ["curriculum", '[data-skeleton="curriculum-canvas"]'],
    ["schedule", '[data-skeleton="scheduled-subjects"]'],
    ["teachers", '[data-skeleton="teachers"]'],
    ["project", '[data-skeleton="option-bank"]'],
    ["documents", '[data-skeleton="support-documents"]'],
  ] as const)("%s: mientras busca el código muestra su esqueleto, sin 404", async (work, selector) => {
    vi.mocked(getAcademicGovernance).mockImplementation(() => new Promise(() => undefined))
    const { container } = mount(work)
    await flush()
    expect(container.querySelector(selector)).not.toBeNull()
    expect(screen.queryByTestId("not-found")).toBeNull()
  })

  it("con una lista guardada que todavía no tiene el código espera la lista nueva antes de decidir", async () => {
    const client = createTestQueryClient()
    client.setQueryData(academicKeys.governance(), governance([{ id: "career-9", code: "SW-OLD" }]))
    mount("teachers", client)
    expect(screen.queryByTestId("not-found")).toBeNull()
    await flush()
    expect(screen.getByTestId("work").textContent).toBe("teachers career-9 SW")
  })

  it("una vez abierta, la pantalla no se pierde si el código deja de estar en la lista", async () => {
    const client = createTestQueryClient()
    mount("curriculum", client)
    await flush()
    vi.mocked(getAcademicGovernance).mockResolvedValue(governance([{ id: "career-9", code: "SW-NEW" }]))
    await act(() => client.refetchQueries({ queryKey: academicKeys.governance() }))
    await flush()
    expect(screen.getByTestId("work").textContent).toBe("curriculum career-9 SW")
  })

  it("si no se puede leer la lista ofrece reintentar, sin 404", async () => {
    vi.mocked(getAcademicGovernance).mockRejectedValue(new ApiError("Sin conexión", 503))
    mount("schedule")
    await flush()
    expect(document.body.textContent).toContain("Sin conexión")
    expect(screen.queryByTestId("not-found")).toBeNull()
  })
})
