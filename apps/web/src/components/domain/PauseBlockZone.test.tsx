import { act, fireEvent, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { RoleDeadlineBanner } from "@/components/domain/RoleDeadlineBanner"
import { PauseBlockZone } from "@/components/domain/PauseBlockZone"
import { flush, renderWithProviders } from "@/test/render"
import type { DashboardDeadline } from "@/api/dashboard"

const current = vi.hoisted(() => ({ state: "paused" as string, audience: "docente" as string }))
const deadline = (): DashboardDeadline => ({ period: "2026", starts_at: "2026-11-01T00:00:00-05:00", due_at: "2026-12-10T23:59:00-05:00", state: current.state, days_until_start: 0, days_until_due: 5, convocation_id: null, classes_ended: false }) as DashboardDeadline

vi.mock("@/state/deadline", () => ({ useDeadline: () => ({ deadline: deadline(), audience: current.audience }), deadlineState: { refresh: vi.fn() } }))
vi.mock("next/navigation", () => ({ usePathname: () => "/docente/mis-silabos" }))
const toastInfo = vi.hoisted(() => vi.fn())
vi.mock("sonner", () => ({ toast: { info: toastInfo } }))

const place = (element: Element, left: number): void => {
  vi.spyOn(element, "getBoundingClientRect").mockReturnValue({ left, right: left + 100, top: 0, bottom: 30, width: 100, height: 30, x: left, y: 0, toJSON: () => ({}) })
}

const mount = (): HTMLElement => {
  renderWithProviders(
    <>
      <RoleDeadlineBanner />
      <PauseBlockZone>
        <button type="button" disabled>Guardar</button>
        <button type="button">Ver</button>
      </PauseBlockZone>
    </>,
  )
  place(screen.getByRole("button", { name: "Guardar" }), 0)
  place(screen.getByRole("button", { name: "Ver" }), 200)
  return screen.getByRole("button", { name: "Ver" }).parentElement!
}

const tap = async (zone: HTMLElement, x: number): Promise<void> => {
  fireEvent(zone, new MouseEvent("pointerup", { bubbles: true, button: 0, clientX: x, clientY: 10 }))
  await act(async () => void (await new Promise((resolve) => setTimeout(resolve, 5))))
  await flush()
}

const notice = (): boolean => toastInfo.mock.calls.some(([title, options]) => title === "El proceso de sílabos está en pausa" && options?.description === "Podrá seguir con sus sílabos cuando se reanude")

describe("aviso al tocar algo bloqueado por la pausa", () => {
  beforeEach(() => {
    current.state = "paused"
    current.audience = "docente"
    toastInfo.mockClear()
  })

  it("recuerda la pausa con un aviso al pulsar sobre un control bloqueado", async () => {
    const zone = mount()
    expect(notice()).toBe(false)
    await tap(zone, 50)
    expect(notice()).toBe(true)
  })

  it("no lo abre al pulsar en otra parte", async () => {
    const zone = mount()
    await tap(zone, 250)
    expect(notice()).toBe(false)
  })

  it("no hace nada si el proceso no está en pausa", async () => {
    current.state = "open"
    const zone = mount()
    await tap(zone, 50)
    expect(notice()).toBe(false)
  })
})
