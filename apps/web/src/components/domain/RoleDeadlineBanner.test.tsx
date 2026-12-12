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

const current: { deadline: DashboardDeadline | null } = { deadline }

vi.mock("next/navigation", () => ({ usePathname: () => "/coordinacion/revisiones" }))
vi.mock("@/state/deadline", () => ({
  deadlineState: { refresh: () => Promise.resolve() },
  useDeadline: () => ({ deadline: current.deadline, audience: "coordinador" }),
}))

describe("RoleDeadlineBanner", () => {
  beforeEach(() => {
    current.deadline = deadline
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

  it("sin plazo no muestra nada", () => {
    current.deadline = null
    const { container } = render(<RoleDeadlineBanner />)

    expect(container.textContent).toBe("")
  })
})
