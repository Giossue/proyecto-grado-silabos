import { act, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { listAvailableScreenHelp } from "@/api/screen-help"
import { AppShell } from "@/components/AppShell"
import { PhoneTools } from "@/components/PhoneTools"
import { screenTourRequests } from "@/lib/phoneMenu"
import { accessibilityPanelOpen } from "@/state/accessibilityPanel"
import { sessionState } from "@/state/session"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"

vi.mock("next/navigation", () => import("@/test/nextNavigation"))
vi.mock("@/api/screen-help", () => ({ listAvailableScreenHelp: vi.fn() }))

const mount = async (path: string, screenKey = path) => {
  navigation.reset(path)
  vi.mocked(listAvailableScreenHelp).mockResolvedValue({ help: [{ screen: screenKey, title: "Ayuda", content: "Texto" }] })
  act(() => sessionState.replace({ user: { id: "u1" }, active_role: { code: "administrador" } } as never))
  const onChoose = vi.fn()
  renderWithProviders(<AppShell><PhoneTools onChoose={onChoose} /></AppShell>)
  await flush()
  return onChoose
}

describe("PhoneTools", () => {
  beforeEach(() => {
    localStorage.clear()
    vi.mocked(listAvailableScreenHelp).mockReset()
    accessibilityPanelOpen.value = false
    act(() => sessionState.clear())
  })

  it("cierra el menú y abre el tutorial o la accesibilidad", async () => {
    const user = userEvent.setup()
    const onChoose = await mount("/admin/usuarios")
    const before = screenTourRequests.value

    await user.click(screen.getByRole("button", { name: "Tutorial de pantalla" }))
    expect(onChoose).toHaveBeenCalledTimes(1)
    await vi.waitFor(() => expect(screenTourRequests.value).toBe(before + 1))

    await user.click(screen.getByRole("button", { name: "Accesibilidad" }))
    expect(onChoose).toHaveBeenCalledTimes(2)
    await vi.waitFor(() => expect(accessibilityPanelOpen.value).toBe(true))
  })

  it("en el sílabo del docente no ofrece el tutorial, igual que la barra", async () => {
    await mount("/docente/mis-silabos/s-1", "/docente/mis-silabos/:syllabus")

    expect(screen.queryByRole("button", { name: "Tutorial de pantalla" })).toBeNull()
    expect(screen.getByRole("button", { name: "Accesibilidad" })).toBeInTheDocument()
  })
})
