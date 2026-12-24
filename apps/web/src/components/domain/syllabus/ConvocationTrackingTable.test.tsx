import { downloadSyllabusArchive } from "@/api/documents"
import { fireEvent, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { getConvocation } from "@/api/convocations"
import { getMallas } from "@/api/career-academics"
import { ConvocationTrackingTable } from "@/components/domain/syllabus/ConvocationTrackingTable"
import { flush, renderWithProviders } from "@/test/render"

vi.mock("@/api/documents", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/api/documents")>()), downloadSyllabusArchive: vi.fn() }))
vi.mock("next/navigation", () => import("@/test/nextNavigation"))
vi.mock("@/api/career-academics", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/api/career-academics")>()), getMallas: vi.fn().mockResolvedValue([]) }))
vi.mock("@/components/ui/select", async () => (await import("@/components/domain/academic/curriculum/curriculumTestUtils")).selectStub)
vi.mock("@/api/convocations", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/api/convocations")>()), getConvocation: vi.fn() }))

const syllabus = (id: string, subject: string, state: string, parallels: string[], malla_id = "m1") => ({
  id, subject, code: `C-${id}`, malla_id, state, estado_visible: state, stage: null, revision_id: null, returned_by: null, iniciado_en: null, parallels, teachers: ["Docente"],
})

describe("ConvocationTrackingTable", () => {
  it("ordena por asignatura, primer paralelo y estado visible al pulsar los encabezados", async () => {
    vi.mocked(getConvocation).mockResolvedValue({
      convocation: { syllabi: [syllabus("1", "Redes", "borrador", ["B"]), syllabus("2", "Álgebra", "aprobado", ["C", "A"]), syllabus("3", "Bases de datos", "sin_iniciar", ["A"])] },
    } as unknown as Awaited<ReturnType<typeof getConvocation>>)
    renderWithProviders(<ConvocationTrackingTable convocationId="conv-1" />)
    await flush()
    const subjects = () => [...document.body.querySelectorAll("tbody tr td:first-child > div:first-child")].map((cell) => cell.textContent)

    expect(subjects()).toEqual(["Redes", "Álgebra", "Bases de datos"])
    fireEvent.click(screen.getByRole("button", { name: "Asignatura" }))
    expect(subjects()).toEqual(["Álgebra", "Bases de datos", "Redes"])
    expect(screen.getByRole("columnheader", { name: "Asignatura" }).getAttribute("aria-sort")).toBe("ascending")
    fireEvent.click(screen.getByRole("button", { name: "Paralelo" }))
    expect(subjects()).toEqual(["Bases de datos", "Redes", "Álgebra"])
    fireEvent.click(screen.getByRole("button", { name: "Estado" }))
    expect(subjects()).toEqual(["Álgebra", "Redes", "Bases de datos"])
    expect(screen.getByRole("columnheader", { name: "Estado" }).getAttribute("aria-sort")).toBe("ascending")
    expect(screen.getByRole("columnheader", { name: "Asignatura" }).hasAttribute("aria-sort")).toBe(false)
    expect(screen.getByRole("status").textContent).toBe("Ordenado por Estado, ascendente, 3 filas")
  })

  it("pone el código, el paralelo y el docente cada uno en su columna", async () => {
    vi.mocked(getConvocation).mockResolvedValue({ convocation: { syllabi: [{ ...syllabus("1", "Redes", "borrador", ["A"]), code: "SW-1", teachers: ["Ana Torres"] }, { ...syllabus("2", "Álgebra", "borrador", ["B"]), code: "SW-2", teachers: [] }] } } as unknown as Awaited<ReturnType<typeof getConvocation>>)
    renderWithProviders(<ConvocationTrackingTable convocationId="conv-1" />)
    await flush()

    expect([...document.body.querySelectorAll("thead th")].map((head) => head.textContent)).toEqual(["Asignatura", "Código", "Paralelo", "Docente", "Estado"])
    expect([...document.body.querySelectorAll("tbody tr")].map((row) => [...row.querySelectorAll("td")].slice(1, 4).map((cell) => cell.textContent))).toEqual([["SW-1", "A", "Ana Torres"], ["SW-2", "B", "—"]])
  })

  it("solo deja abrir los sílabos enviados: uno en borrador o sin iniciar no se abre, aunque tenga un envío anterior", async () => {
    vi.mocked(getConvocation).mockResolvedValue({
      convocation: {
        syllabi: [
          { ...syllabus("1", "Redes", "borrador", ["A"]), revision_id: "rev-viejo" },
          { ...syllabus("2", "Álgebra", "en_revision", ["A"]), revision_id: "rev-2" },
          syllabus("3", "Bases de datos", "sin_iniciar", ["A"]),
        ],
      },
    } as unknown as Awaited<ReturnType<typeof getConvocation>>)
    renderWithProviders(<ConvocationTrackingTable convocationId="conv-1" />)
    await flush()

    const links = [...document.body.querySelectorAll<HTMLAnchorElement>("tbody a")].map((link) => [link.textContent, link.getAttribute("href")])
    expect(links).toEqual([["Álgebra", "/coordinacion/revision/cola/rev-2"]])
  })

  it("deja elegir una malla y solo muestra los sílabos de esa malla", async () => {
    vi.mocked(getMallas).mockResolvedValue([
      { id: "m1", code: "SW-2024", modality: "presencial", cycle_count: 8, state: "vigente", subject_count: 40 },
      { id: "m2", code: "SW-2019", modality: "presencial", cycle_count: 8, state: "cerrada", subject_count: 38 },
    ])
    vi.mocked(getConvocation).mockResolvedValue({
      convocation: { syllabi: [syllabus("1", "Redes", "borrador", ["A"], "m1"), syllabus("2", "Álgebra", "aprobado", ["A"], "m2"), syllabus("3", "Bases de datos", "sin_iniciar", ["A"], "m1")] },
    } as unknown as Awaited<ReturnType<typeof getConvocation>>)
    renderWithProviders(<ConvocationTrackingTable convocationId="conv-2" />)
    await flush()
    const subjects = () => [...document.body.querySelectorAll("tbody tr td:first-child > div:first-child")].map((cell) => cell.textContent)

    expect(subjects()).toHaveLength(3)
    expect(screen.getByText("Todas las mallas")).not.toBeNull()
    fireEvent.click(screen.getByText(/^Malla SW-2019 · /))
    await flush()
    expect(subjects()).toEqual(["Álgebra"])
    fireEvent.click(screen.getByText("Todas las mallas"))
    await flush()
    expect(subjects()).toHaveLength(3)
  })

  it("al seleccionar solo se marcan los aprobados y «todos» respeta el filtro", async () => {
    vi.mocked(getMallas).mockResolvedValue([])
    vi.mocked(getConvocation).mockResolvedValue({
      convocation: { syllabi: [syllabus("1", "Redes", "borrador", ["B"]), syllabus("2", "Álgebra", "aprobado", ["C"]), syllabus("3", "Cálculo", "aprobado", ["A"])] },
    } as unknown as Awaited<ReturnType<typeof getConvocation>>)
    vi.mocked(downloadSyllabusArchive).mockResolvedValue({ file: new Blob(), omitted: 0 })
    URL.createObjectURL = vi.fn(() => "blob:zip")
    URL.revokeObjectURL = vi.fn()
    renderWithProviders(<ConvocationTrackingTable convocationId="conv-3" />)
    await flush()

    fireEvent.click(screen.getByRole("button", { name: "Seleccionar" }))
    expect(screen.getAllByRole("checkbox").map((box) => box.getAttribute("aria-label"))).toEqual(["Seleccionar los sílabos aprobados de esta página", "Seleccionar Álgebra, paralelo C", "Seleccionar Cálculo, paralelo A"])
    expect(screen.getByRole("button", { name: "Descargar todos (2)" })).toBeTruthy()
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "cálculo" } })
    fireEvent.click(screen.getByRole("button", { name: "Descargar todos (1)" }))
    await flush()
    expect(downloadSyllabusArchive).toHaveBeenCalledWith(["3"])
  })

  it("busca por el nombre de la asignatura, no por su código", async () => {
    vi.mocked(getConvocation).mockResolvedValue({ convocation: { syllabi: [syllabus("77", "Redes", "borrador", ["B"])] } } as unknown as Awaited<ReturnType<typeof getConvocation>>)
    renderWithProviders(<ConvocationTrackingTable convocationId="conv-5" />)
    await flush()
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "C-77" } })
    expect(screen.queryByText("Redes")).toBeNull()
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "redes" } })
    expect(screen.getByText("Redes")).toBeTruthy()
  })

  it("sin aprobados no ofrece seleccionar", async () => {
    vi.mocked(getConvocation).mockResolvedValue({ convocation: { syllabi: [syllabus("1", "Redes", "borrador", ["B"])] } } as unknown as Awaited<ReturnType<typeof getConvocation>>)
    renderWithProviders(<ConvocationTrackingTable convocationId="conv-4" />)
    await flush()
    expect(screen.queryByRole("button", { name: "Seleccionar" })).toBeNull()
  })
})
