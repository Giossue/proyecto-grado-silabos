import { fireEvent, screen } from "@testing-library/react"
import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { getConvocation } from "@/api/convocations"
import { getDashboard, type Dashboard } from "@/api/dashboard"
import { getSession } from "@/api/session"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"
import CoordinationTrackingPage from "./CoordinationTrackingPage"

vi.mock("next/navigation", () => import("@/test/nextNavigation"))
vi.mock("@/api/session", () => ({ getSession: vi.fn() }))
vi.mock("@/api/dashboard", () => ({ getDashboard: vi.fn() }))
vi.mock("@/api/career-academics", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/api/career-academics")>()), getMallas: vi.fn().mockResolvedValue([]) }))
vi.mock("@/api/convocations", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/api/convocations")>()), getConvocation: vi.fn() }))
vi.mock("@/components/domain/PageFrame", () => ({
  PageFrame: ({ banner, actions, children }: { banner?: ReactNode; actions?: ReactNode; children?: ReactNode }) => (
    <div>
      {banner}
      <div className="actions">{actions}</div>
      {children}
    </div>
  ),
}))

const summary = (convocationId: string | null): Dashboard => ({
  metrics: [],
  setup: { title: convocationId ? "Pendientes" : "Antes de empezar", intro: "", done: 3, total: 4, started: convocationId !== null, ready: false, steps: ["curriculum", "scheduled_subjects", "parallels", "teachers"].map((key) => ({ key, label: key, hint: "", done: key !== "parallels", action: null })) },
  deadline: { period: "2026-2027", starts_at: "2026-10-26", due_at: "2026-10-30", state: "active", days_until_start: 0, days_until_due: 3, convocation_id: convocationId, classes_ended: false },
  coordination_convocation: { process_id: "p1", period: "2026-2027", convocation_id: convocationId, state: convocationId ? "en_curso" : null, process_open: true },
})

const mountPage = () => renderWithProviders(<CoordinationTrackingPage />)

describe("CoordinationTrackingPage", () => {
  beforeEach(() => {
    navigation.reset("/coordinacion/revision/seguimiento")
    vi.mocked(getSession).mockResolvedValue({ active_role: { code: "coordinador" } } as Awaited<ReturnType<typeof getSession>>)
    vi.mocked(getDashboard).mockResolvedValue(summary("c1"))
    vi.mocked(getConvocation).mockReset().mockResolvedValue({
      convocation: {
        id: "c1", name: "Software", state: "en_curso", process: { name: "P", state: "en_curso" }, period: "2026-2027", template: "Oficial", start_date: null, draft_deadline: null,
        counts: { total: 2, not_started: 1, draft: 0, in_review: 1, approved: 0 },
        syllabi: [{ id: "s2", subject: "Programación Orientada a Objetos", code: "SW-B2-006", malla_id: "m1", state: "sin_iniciar", estado_visible: "sin_iniciar", iniciado_en: null, parallels: ["A"], teachers: ["Eduardo Narvaez"] }],
      },
    })
  })

  it("muestra cómo va cada sílabo del proceso", async () => {
    const { container, unmount } = mountPage()
    await flush()

    expect(getConvocation).toHaveBeenCalledWith("c1")
    expect(container.textContent).toContain("Programación Orientada a Objetos")
    expect(container.querySelector('.overflow-x-auto > div > [data-slot="table-container"]')).toBeNull()
    unmount()
  })

  it("sin proceso de sílabos dice que aún no hay datos", async () => {
    vi.mocked(getDashboard).mockResolvedValue(summary(null))
    const { container, unmount } = mountPage()
    await flush()

    expect(container.textContent).toContain("Aún no hay proceso de sílabos abierto en su carrera")
    expect(container.querySelector("#convocation-syllabi-search-none")).not.toBeNull()
    expect(container.querySelector("#convocation-syllabi-search-state-none")).not.toBeNull()
    expect(container.querySelector("table")).not.toBeNull()
    expect(getConvocation).not.toHaveBeenCalled()
    unmount()
  })
})
