import { act, cleanup, render } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { Session } from "@/api/session"
import { ShellSkeleton } from "@/components/ShellSkeleton"
import { AppSidebarLayout } from "@/layouts/app/AppSidebarLayout"
import type { RoleCode } from "@/lib/routes"
import { sessionState } from "@/state/session"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"

const search = vi.hoisted(() => ({ forbidden: false }))
const { listAvailableScreenHelp, getDashboard } = vi.hoisted(() => ({ listAvailableScreenHelp: vi.fn(), getDashboard: vi.fn() }))

vi.mock("next/navigation", async () => {
  const real = await import("@/test/nextNavigation")
  return {
    ...real,
    useSearchParams: () => {
      if (search.forbidden) throw new Error("La carcasa se pinta fuera de Suspense: no puede leer los parámetros de la dirección")
      return real.useSearchParams()
    },
  }
})
vi.mock("@/api/notifications", () => ({ getNotifications: vi.fn().mockResolvedValue({ unread_count: 0, filters: { status: "unread" }, notifications: { data: [], current_page: 1, last_page: 1, total: 0 } }), markAllNotificationsRead: vi.fn(), markNotificationRead: vi.fn(), openNotification: vi.fn() }))
vi.mock("@/api/dashboard", () => ({ getDeadline: vi.fn().mockResolvedValue({ deadline: null }), getDashboard }))
vi.mock("@/api/screen-help", () => ({ listAvailableScreenHelp }))

const SCREENS: [RoleCode, string][] = [
  ["administrador", "/admin/periodos"],
  ["administrador", "/admin/facultades-y-carreras/carreras"],
  ["coordinador", "/coordinacion/revision/seguimiento"],
  ["coordinador", "/coordinacion/proyecto-carrera/documentos-apoyo"],
  ["docente", "/docente/mis-silabos"],
  ["bibliotecario", "/biblioteca/revision/historial"],
]

const sessionOf = (code: RoleCode): Session =>
  ({ user: { id: "u-1", name: "Ada Persona", email: "ada@example.test", email_verified: true, can_edit_identity: false }, active_role: { id: "r-1", code, career_id: null, career_name: null }, available_roles: [{ id: "r-1", code, career_id: null, career_name: null }] }) as Session

const withoutIds = (html: string): string => html.replace(/ (id|aria-controls|aria-labelledby|aria-describedby)="[^"]*"/g, "")
const pieces = () => ({
  menu: withoutIds(document.querySelector('[data-slot="sidebar"]')!.outerHTML),
  toggle: withoutIds(document.querySelector("[data-app-header] > div")!.outerHTML),
  title: document.querySelector("[data-app-header] > p")!.outerHTML,
})
const actions = () =>
  [...document.querySelectorAll('[data-app-header] > div:last-child :is(button, [data-header-shape])')]
    .filter((item) => !item.classList.contains("hidden") && !item.classList.contains("sm:hidden"))
    .map((item) => ({ icon: [...item.querySelectorAll("svg")].map((icon) => icon.getAttribute("class")!.match(/lucide-[a-z-]+/)![0]), classes: item.getAttribute("class")!.replace(" sm:w-[var(--header-user-width,10rem)]", "") }))

const loading = () => {
  search.forbidden = true
  render(<ShellSkeleton />)
  const seen = { ...pieces(), actions: actions() }
  search.forbidden = false
  cleanup()
  return seen
}

describe("la carcasa mientras se confirma la sesión", () => {
  beforeEach(() => {
    localStorage.clear()
    vi.spyOn(window, "matchMedia").mockImplementation((query: string) => ({ matches: query.includes("min-width: 640px"), media: query, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList)
    getDashboard.mockResolvedValue({ metrics: [], setup: null, deadline: null, coordination_convocation: null })
  })

  afterEach(() => {
    act(() => sessionState.clear())
    vi.restoreAllMocks()
  })

  it.each(SCREENS)("de %s en %s ya tiene el mismo menú, botón, título e íconos que la barra real", async (code, path) => {
    navigation.reset(path)
    listAvailableScreenHelp.mockResolvedValue({ help: [{ screen: path, title: "Ayuda", content: "Texto" }] })
    const before = loading()

    act(() => sessionState.replace(sessionOf(code)))
    renderWithProviders(<AppSidebarLayout><p>Contenido</p></AppSidebarLayout>)
    await flush()
    await flush()

    expect(before.menu).toContain('data-slot="sidebar-menu-button"')
    expect(pieces()).toEqual({ menu: before.menu, toggle: before.toggle, title: before.title })
    expect(before.actions.map(({ icon }) => icon)).toEqual([["lucide-map"], ["lucide-bell"], ["lucide-circle-user", "lucide-chevron-down"]])
    expect(actions().map(({ icon }) => icon)).toEqual(before.actions.map(({ icon }) => icon))
    expect(actions()[1]!.classes).toBe(before.actions[1]!.classes)
  })

  it("no enseña ningún dato de la persona y deja en gris su nombre y la franja del plazo", () => {
    navigation.reset("/coordinacion/revision/cola")
    act(() => sessionState.replace(sessionOf("coordinador")))
    const { container } = render(<ShellSkeleton />)

    expect(container.textContent).not.toContain("Ada")
    expect(container.querySelector('[data-header-shape="user"]')!.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(2)
    expect(container.querySelector("[data-notice-skeleton]")).not.toBeNull()
    expect(container.querySelector('[role="status"]')!.textContent).toBe("Cargando la pantalla…")
  })

  it("deja el menú en gris donde la dirección no dice el rol", () => {
    navigation.reset("/notificaciones")
    const { container } = render(<ShellSkeleton />)

    expect(container.querySelector("a")).toBeNull()
    expect(container.querySelector('[data-slot="sidebar"]')!.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(10)
  })

  it("en el sílabo del docente no pone el tutorial, igual que la barra real", () => {
    navigation.reset("/docente/mis-silabos/s-1")
    loading()
    render(<ShellSkeleton />)

    expect(document.querySelector(".lucide-map")).toBeNull()
    expect(document.querySelector(".lucide-bell")).not.toBeNull()
  })

  it("guarda el sitio de «Cambiar carrera o rol» y «Pendientes» solo si la persona los tenía", () => {
    navigation.reset("/admin/periodos")
    const { container } = render(<ShellSkeleton />)

    for (const extra of ["scope", "checklist"]) {
      const shape = container.querySelector(`[data-header-shape="${extra}"]`)!
      expect(shape).toHaveClass("hidden")
      expect(shape.getAttribute("class")).toContain(`[html[data-header-extras~=${extra}]_&]:inline-flex`)
    }
  })

  it.each(["/ingresar", "/rol", "/visor-pdf", "/verificar/firma/abc"])("en %s, que no lleva menú, no pinta nada", (path) => {
    navigation.reset(path)
    const { container } = render(<ShellSkeleton />)

    expect(container).toBeEmptyDOMElement()
  })
})
