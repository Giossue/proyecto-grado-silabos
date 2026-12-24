import { act, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { listAvailableScreenHelp } from "@/api/screen-help"
import { ScreenHelpButton } from "@/components/domain/ScreenHelpButton"
import { screenTourRequests } from "@/lib/phoneMenu"
import { sessionState } from "@/state/session"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"

vi.mock("next/navigation", () => import("@/test/nextNavigation"))
vi.mock("@/api/screen-help", () => ({ listAvailableScreenHelp: vi.fn() }))

const help = { screen: "/admin/usuarios", title: "Usuarios y roles", content: "Primer párrafo.\n\nSegundo párrafo." }
const signIn = (): void => act(() => sessionState.replace({ user: { id: "u1" }, active_role: { code: "administrador" } } as never))
const visible = (element: Element) => Object.defineProperty(element, "getClientRects", { value: () => [{}] })
const button = (): HTMLElement => screen.getByRole("button", { name: "Tutorial de pantalla" })

const openedPopover = (): Promise<Element> => vi.waitFor(() => {
  const popover = document.body.querySelector(".driver-popover")
  if (!popover) throw new Error("La guía aún no se abre")

  return popover
})

describe("ScreenHelpButton", () => {
  beforeEach(() => {
    localStorage.clear()
    document.body.innerHTML = ""
    navigation.reset("/admin/usuarios")
    vi.mocked(listAvailableScreenHelp).mockReset()
    sessionState.clear()
  })

  it("sin elementos que señalar, la guía muestra el texto completo de la pantalla", async () => {
    vi.mocked(listAvailableScreenHelp).mockResolvedValue({ help: [help] })
    signIn()
    const user = userEvent.setup()
    renderWithProviders(<main><ScreenHelpButton /></main>)
    await flush()

    expect(listAvailableScreenHelp).toHaveBeenCalledTimes(1)
    await user.click(button())
    const popover = await openedPopover()
    expect(popover.textContent).toContain("Usuarios y roles")
    expect(popover.textContent).toContain("Segundo párrafo.")
  })

  it("con elementos en pantalla, empieza señalando el primero, sin texto previo, y recorre cada elemento con su avance", async () => {
    vi.mocked(listAvailableScreenHelp).mockResolvedValue({ help: [help] })
    signIn()
    document.body.insertAdjacentHTML("beforeend", '<div data-tour="page-actions">Acciones</div><div data-slot="table-container">Tabla</div>')
    document.body.querySelectorAll("[data-tour], [data-slot]").forEach(visible)
    const user = userEvent.setup()
    renderWithProviders(<main><ScreenHelpButton /></main>)
    await flush()

    await user.click(button())
    let popover = await openedPopover()
    expect(popover.textContent).toContain("Crear cuentas")
    expect(popover.textContent).toContain("1 de 2")
    expect(popover.textContent).not.toContain("Primer párrafo.")
    expect(document.body.querySelector('[data-tour="page-actions"]')!.classList).toContain("driver-active-element")
    ;(popover.querySelector(".driver-popover-next-btn") as HTMLElement).click()
    popover = document.body.querySelector(".driver-popover")!
    expect(popover.textContent).toContain("Cuentas")
    expect(popover.textContent).toContain("2 de 2")
  })

  it("no muestra el botón si la pantalla no tiene ayuda", async () => {
    vi.mocked(listAvailableScreenHelp).mockResolvedValue({ help: [] })
    signIn()
    renderWithProviders(<main><ScreenHelpButton /></main>)
    await flush()

    expect(screen.queryByRole("button", { name: "Tutorial de pantalla" })).toBeNull()
  })

  it("es un botón del header con icono de mapa y el tooltip «Tutorial de pantalla»", async () => {
    vi.mocked(listAvailableScreenHelp).mockResolvedValue({ help: [help] })
    signIn()
    const user = userEvent.setup()
    renderWithProviders(<header><ScreenHelpButton /></header>)
    await flush()

    expect(button().closest("header")).not.toBeNull()
    expect(button()).not.toHaveClass("fixed")
    expect(button()).not.toHaveAttribute("data-floating-tool")
    expect(button().querySelector("svg.lucide-map")).not.toBeNull()
    expect(button().textContent).toBe("")
    await user.hover(button())
    expect((await screen.findAllByText("Tutorial de pantalla")).length).toBeGreaterThan(0)
  })

  it("en celular no va en la barra: la guía empieza desde el menú lateral y al cerrarse el foco vuelve a ☰", async () => {
    vi.mocked(listAvailableScreenHelp).mockResolvedValue({ help: [help] })
    signIn()
    renderWithProviders(<header><button data-menu-button>Abrir el menú</button><ScreenHelpButton inMenu /></header>)
    await flush()

    expect(button()).toHaveClass("max-sm:hidden")
    act(() => { screenTourRequests.value += 1 })
    const popover = await openedPopover()
    ;(popover.querySelector(".driver-popover-close-btn") as HTMLElement).click()
    await vi.waitFor(() => expect(screen.getByText("Abrir el menú")).toHaveFocus())
  })
})
