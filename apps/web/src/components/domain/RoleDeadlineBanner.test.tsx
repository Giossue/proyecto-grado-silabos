import { render } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { DashboardDeadline } from "@/api/dashboard"
import { RoleDeadlineBanner } from "@/components/domain/RoleDeadlineBanner"

const deadline: DashboardDeadline = {
  period: "2026-2027",
  starts_at: "2026-09-24T00:00:00Z",
  due_at: "2026-09-28T00:00:00Z",
  state: "active",
  days_until_start: 0,
  days_until_due: 15,
  convocation_id: "c1",
  classes_ended: false,
}

const current: { deadline: DashboardDeadline | null; noProcess: boolean; audience: string; pending: boolean } = { deadline, noProcess: false, audience: "coordinador", pending: false }

vi.mock("next/navigation", () => ({ usePathname: () => "/coordinacion/revision/cola" }))
vi.mock("@/state/deadline", () => ({
  deadlineState: { refresh: () => Promise.resolve() },
  useDeadline: () => ({ deadline: current.deadline, audience: current.audience, noProcess: current.noProcess, pending: current.pending }),
}))

describe("RoleDeadlineBanner", () => {
  beforeEach(() => {
    current.deadline = deadline
    current.noProcess = false
    current.audience = "coordinador"
    current.pending = false
  })

  it("mientras llega el plazo, reserva el alto de la franja para que el contenido no salte", () => {
    current.deadline = null
    current.pending = true
    const { container } = render(<RoleDeadlineBanner />)

    expect(container.querySelector("[data-notice-skeleton]")).not.toBeNull()
  })

  it("con el plazo en curso, la franja se ve en todas las pantallas y la guía la señala", () => {
    const { container } = render(<RoleDeadlineBanner />)
    const banner = container.querySelector<HTMLElement>('[role="status"]')!

    expect(banner.closest(".sm\\:hidden")).toBeNull()
    expect(banner.dataset.tour).toBe("deadline")
    expect(banner.textContent).toBe("Quedan 15 días para recibir y revisar los sílabos de su carreraPlazo máximo: 28 de septiembre de 2026")
  })

  it("si venció el plazo, la franja se ve en todas las pantallas", () => {
    current.deadline = { ...deadline, state: "overdue" }
    const { container } = render(<RoleDeadlineBanner />)

    expect(container.querySelector('[role="status"]')?.closest(".sm\\:hidden")).toBeNull()
    expect(container.textContent).toContain("Venció el plazo de entrega de los sílabos")
  })

  it("si el docente no tiene sílabos pendientes, la franja sale igual y lo dice con el plazo", () => {
    current.audience = "docente"
    current.deadline = { ...deadline, state: "done" }
    const { container } = render(<RoleDeadlineBanner />)

    expect(container.querySelector('[role="status"]')!.textContent).toMatch(/^No tiene sílabos pendientes de entregarPlazo máximo: \d+ de \S+ de \d{4}$/)
  })

  it("sin plazo no muestra nada", () => {
    current.deadline = null
    const { container } = render(<RoleDeadlineBanner />)

    expect(container.textContent).toBe("")
  })

  it("cuando todavía no hay proceso abierto, la franja lo avisa a cada rol con su texto", () => {
    current.deadline = null
    current.noProcess = true
    const expected: Record<string, string> = {
      docente: "Sus sílabos estarán disponibles cuando Administración lo abra",
      coordinador: "Los sílabos de su carrera estarán disponibles cuando Administración lo abra",
      bibliotecario: "Los sílabos por revisar estarán disponibles cuando Administración lo abra",
      administrador: "Puede abrir uno desde Periodos académicos",
    }
    for (const [audience, detail] of Object.entries(expected)) {
      current.audience = audience
      const { container, unmount } = render(<RoleDeadlineBanner />)
      expect(container.querySelector('[role="status"]')?.textContent).toBe(`No hay un proceso de sílabos abierto${detail}`)
      unmount()
    }
  })
})
