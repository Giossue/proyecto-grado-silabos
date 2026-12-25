import { act, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { listAvailableScreenHelp } from "@/api/screen-help"
import { AssistantWindow } from "@/components/domain/ai/AssistantWindow"
import { initializeTheme } from "@/composables/useAppearance"
import { AppSidebarLayout } from "@/layouts/app/AppSidebarLayout"
import { curriculumEditorState } from "@/state/curriculumEditor"
import { screenHelpState } from "@/state/screenHelp"
import { sessionState } from "@/state/session"
import { templateEditorState } from "@/state/templateEditor"
import { logoutConfirmOpen } from "@/state/shellDialogs"
import { navigateTo } from "@/lib/pageReload"
import { navigation } from "@/test/nextNavigation"
import { flush, renderWithProviders } from "@/test/render"

const { getDeadline, getDashboard, getNotifications, leaveActiveRole, logout, selectActiveRole, updateAccessibility } = vi.hoisted(() => ({
  getDeadline: vi.fn(),
  getDashboard: vi.fn(),
  getNotifications: vi.fn(),
  leaveActiveRole: vi.fn(),
  logout: vi.fn(),
  selectActiveRole: vi.fn(),
  updateAccessibility: vi.fn(),
}))

vi.mock("next/navigation", () => import("@/test/nextNavigation"))
vi.mock("@/lib/pageReload", () => ({ reloadPage: vi.fn(), navigateTo: vi.fn() }))
vi.mock("@/api/notifications", () => ({ getNotifications, markAllNotificationsRead: vi.fn(), markNotificationRead: vi.fn(), openNotification: vi.fn() }))
vi.mock("@/api/dashboard", () => ({ getDeadline, getDashboard }))
vi.mock("@/api/screen-help", () => ({ listAvailableScreenHelp: vi.fn().mockResolvedValue({ help: [] }) }))
vi.mock("@/api/session", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/api/session")>(),
  leaveActiveRole,
  logout,
  selectActiveRole,
  updateAccessibility,
}))

const administratorSession = {
  user: { id: "user-1", name: "Ada Admin", email: "ada@example.test", email_verified: true, can_edit_identity: true },
  active_role: { id: "role-1", code: "administrador" as const, career_id: null, career_name: null },
  available_roles: [
    { id: "role-1", code: "administrador" as const, career_id: null, career_name: null },
    { id: "role-2", code: "coordinador" as const, career_id: "career-1", career_name: "Software" },
  ],
}

const mountShell = async () => {
  const view = renderWithProviders(<AppSidebarLayout><p>Contenido</p></AppSidebarLayout>)
  await flush()
  return view
}

const userMenuButton = (): HTMLElement => document.querySelector<HTMLElement>('header [data-user-menu]')!

const openUserMenu = async (user: ReturnType<typeof userEvent.setup>): Promise<void> => {
  await user.click(userMenuButton())
  await flush()
}

describe("AppSidebarLayout", () => {
  beforeEach(() => {
    localStorage.clear()
    initializeTheme()
    navigation.reset("/admin/periodos")
    sessionState.replace(administratorSession)
    getDeadline.mockResolvedValue({ deadline: null })
    getDashboard.mockResolvedValue({ metrics: [], setup: null, deadline: null, coordination_convocation: null })
    getNotifications.mockResolvedValue({ unread_count: 3, filters: { status: "unread" }, notifications: { data: [], current_page: 1, last_page: 1, total: 0 } })
    logout.mockResolvedValue(undefined)
    updateAccessibility.mockResolvedValue({})
  })

  afterEach(() => {
    act(() => {
      curriculumEditorState.setOpen(false)
      logoutConfirmOpen.value = false
    })
    sessionState.clear()
  })

  it("al pie de la barra lateral va la cuadrícula de la librería de la UEB, con su velo", async () => {
    await mountShell()
    const layer = document.querySelector('[data-sidebar="sidebar"] [data-slot="sidebar-grid-layer"]')!

    expect(layer).toHaveAttribute("aria-hidden", "true")
    expect(layer.querySelector('[data-slot="sidebar-grid"]')).not.toBeNull()
    expect(layer.querySelector('[data-slot="sidebar-grid-veil"]')).not.toBeNull()
  })

  it("muestra el aviso de plazo bajo la barra superior en cualquier pantalla del coordinador, y no a Administración", async () => {
    getDeadline.mockResolvedValue({ deadline: { period: "2026-2027", starts_at: "2026-10-26", due_at: "2026-10-30", state: "active", days_until_start: 0, days_until_due: 3, convocation_id: "c1", classes_ended: false, career_pending: false } })
    act(() => sessionState.replace({ ...administratorSession, active_role: { id: "role-2", code: "coordinador", career_id: "career-1", career_name: "Software" } }))
    await mountShell()

    const banner = (await screen.findByText(/Quedan 3 días/)).closest<HTMLElement>('[role="status"]')!
    expect(banner.textContent).toBe("Quedan 3 días para recibir y revisar los sílabos de su carreraPlazo máximo: 30 de octubre de 2026")
    expect(banner.compareDocumentPosition(document.querySelector("header")!) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy()
    const calls = getDeadline.mock.calls.length

    getDeadline.mockResolvedValue({ deadline: null })
    act(() => sessionState.replace(administratorSession))
    await flush()
    expect(document.body.textContent).not.toContain("Quedan 3 días")
    expect(getDeadline).toHaveBeenCalledTimes(calls + 1)
  })

  it("el título de la barra superior ocupa su propia columna", async () => {
    getDeadline.mockResolvedValue({ deadline: { period: "2026-2027", starts_at: "2026-10-26", due_at: "2026-11-30", state: "active", days_until_start: 0, days_until_due: 28, convocation_id: "c1", classes_ended: false, career_pending: false } })
    act(() => sessionState.replace({ ...administratorSession, active_role: { id: "role-2", code: "coordinador", career_id: "career-1", career_name: "Software" } }))
    await mountShell()

    const header = document.querySelector<HTMLElement>("header[data-app-header]")!
    const title = screen.getByText("Sílabos UEB", { selector: "header p" })
    expect(header).toHaveClass("lg:grid", "lg:grid-cols-[minmax(max-content,1fr)_minmax(0,max-content)_minmax(max-content,1fr)]")
    expect(title).not.toHaveClass("absolute")
    expect(title).toHaveClass("overflow-x-clip", "text-ellipsis", "whitespace-nowrap", "max-lg:hidden", "text-[1.875rem]", "font-(family-name:--ueb-font-brand)")
    expect(title.parentElement).toBe(header)
  })

  it("publica la altura del aviso de plazo para lo que se fija debajo en el teléfono", async () => {
    const observed: Array<{ target: Element; notify: () => void }> = []
    vi.stubGlobal("ResizeObserver", class {
      constructor(private readonly callback: () => void) {}
      observe(target: Element) { observed.push({ target, notify: this.callback }) }
      unobserve() {}
      disconnect() {}
    })
    try {
      const { unmount } = await mountShell()
      const banner = observed.find((entry) => entry.target.classList.contains("max-sm:top-(--app-header-height)"))!
      Object.defineProperty(banner.target, "offsetHeight", { configurable: true, value: 42 })
      act(() => banner.notify())
      expect(document.documentElement.style.getPropertyValue("--app-banner-height")).toBe("42px")

      unmount()
      expect(document.documentElement.style.getPropertyValue("--app-banner-height")).toBe("")
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("la barra superior va de lado a lado, encima del menú y del contenido, con el logo a la izquierda", async () => {
    await mountShell()

    const header = document.querySelector<HTMLElement>("header[data-app-header]")!
    const row = header.nextElementSibling as HTMLElement
    expect(header.closest("#contenido")).toBeNull()
    expect(row.querySelector('[data-slot="sidebar"]')).not.toBeNull()
    expect(row.querySelector("#contenido")).not.toBeNull()
    expect(row.querySelector("#contenido")).toHaveClass("sm:border-t-2", "sm:border-navbar-border")
    expect(header.className.replace("max-sm:border-b-2", "")).not.toContain("border-b")
    expect(header).toHaveClass("sticky", "top-0")
    expect(header).not.toHaveClass("max-sm:fixed")
    expect(document.querySelector('[data-slot="sidebar-container"]')).toHaveClass("top-(--app-header-height)", "h-[calc(100dvh-var(--app-header-height))]")
    expect(document.querySelector('[data-slot="sidebar-container"]')).not.toHaveClass("h-svh")
  })

  it("muestra la navegación del rol y el indicador de notificaciones sin leer", async () => {
    await mountShell()

    expect(document.body.textContent).toContain("Usuarios")
    const sidebar = document.querySelector<HTMLElement>('[data-sidebar="sidebar"]')!
    expect(sidebar.textContent).not.toContain("Panel")
    expect(document.querySelector("header[data-app-header] [data-app-logo] img")?.getAttribute("src")).toContain("logo-ueb-blanco")
    expect(sidebar.querySelector('[data-sidebar="header"]')).toHaveClass("md:hidden")
    const current = sidebar.querySelector('a[href="/admin/periodos"]')!
    expect(current).toHaveAttribute("data-active")
    expect(current.getAttribute("aria-current")).toBe("page")
    expect(sidebar.textContent).not.toContain("Configuración")
    expect(sidebar.querySelector('[aria-label="Rol y carrera activos"]')).toBeNull()
    expect(sidebar.querySelector('[data-user-menu]')).toBeNull()
    expect(userMenuButton().textContent).toContain("Ada Admin")
    expect(document.body.textContent).not.toContain("Mis sílabos")
    expect(document.querySelector('[aria-label="Asistente curricular"]')).toBeNull()
    const notificationsButton = await screen.findByRole("button", { name: "Notificaciones sin leer" })
    expect(notificationsButton.querySelector('[data-slot="badge"]')?.textContent).toBe("")
  })

  it("no muestra Panel a Coordinación: entra a Revisión", async () => {
    sessionState.replace({ ...administratorSession, active_role: { id: "role-coordinador", code: "coordinador", career_id: "career-1", career_name: "Software" } })
    navigation.reset("/coordinacion/revision/cola")
    await mountShell()

    const sidebar = document.querySelector<HTMLElement>('[data-sidebar="sidebar"]')!
    expect([...sidebar.querySelectorAll('[data-sidebar="content"] a')].map((link) => link.textContent)).toEqual(["Inicio", "Cola de revisión", "Seguimiento", "Historial", "Malla", "Materias y asignaciones", "Docentes"])
    expect(sidebar.textContent).not.toContain("Antes de empezar")
    expect(sidebar.textContent).not.toContain("Fuentes académicas")
    expect(sidebar.querySelector('a[href="/coordinacion/fuentes"]')).toBeNull()
    await userEvent.click(screen.getByRole("button", { name: "Proyecto de carrera" }))
    expect([...sidebar.querySelectorAll('a[href="/coordinacion/proyecto-carrera/banco-de-opciones"], a[href="/coordinacion/proyecto-carrera/documentos-apoyo"]')].map((link) => link.textContent)).toEqual(["Banco de opciones", "Documentos de apoyo"])
    expect(document.querySelector('[aria-label="Asistente curricular"]')).toBeNull()
  })

  it("a Biblioteca le muestra el menú lateral con la cola de revisión y el historial", async () => {
    sessionState.replace({ ...administratorSession, active_role: { id: "role-bibliotecario", code: "bibliotecario", career_id: null, career_name: null } })
    navigation.reset("/biblioteca/revision/cola")
    await mountShell()

    const sidebar = document.querySelector<HTMLElement>('[data-sidebar="sidebar"]')!
    expect([...sidebar.querySelectorAll('[data-sidebar="content"] a')].map((link) => link.textContent)).toEqual(["Inicio", "Cola de revisión", "Historial"])
    expect(sidebar.querySelector('a[href="/biblioteca/revision/historial"]')).not.toBeNull()
    expect(document.querySelector("header [data-app-logo]")).not.toBeNull()
  })

  it("al docente le muestra el menú lateral con sus sílabos y el historial, y le deja cambiar de rol desde la barra superior", async () => {
    sessionState.replace({ ...administratorSession, active_role: { id: "role-docente", code: "docente", career_id: "career-1", career_name: "Software" } })
    navigation.reset("/docente/mis-silabos")
    const user = userEvent.setup()
    await mountShell()

    const sidebar = document.querySelector<HTMLElement>('[data-sidebar="sidebar"]')!
    expect([...sidebar.querySelectorAll('[data-sidebar="content"] a')].map((link) => link.textContent)).toEqual(["Inicio", "Vigentes", "Historial"])
    expect(sidebar.querySelector('a[href="/docente/historial"]')).not.toBeNull()
    expect(document.querySelector("header [data-app-logo]")).not.toBeNull()
    expect(document.querySelector('header [role="progressbar"]')).toBeNull()

    leaveActiveRole.mockResolvedValue({ ...administratorSession, active_role: null })
    await user.click(document.body.querySelector<HTMLElement>('header [data-test="switch-scope"]')!)
    await flush()

    expect(leaveActiveRole).toHaveBeenCalled()
    expect(navigation.pathname).toBe("/rol")
    expect(sessionState.current.value?.active_role).toBeNull()
  })

  it("el botón para plegar el menú dice en español qué hace y lo muestra al pasar el cursor", async () => {
    const user = userEvent.setup()
    await mountShell()
    const toggle = screen.getByRole("button", { name: "Ocultar menú" })

    expect(toggle.closest("header[data-app-header]")).not.toBeNull()
    expect(screen.queryByRole("button", { name: /Toggle Sidebar/ })).toBeNull()
    await user.hover(toggle)
    await waitFor(() => expect(document.querySelector('[data-slot="tooltip-content"]')).toHaveTextContent("Ocultar menú"), { timeout: 3000 })
    await user.click(toggle)
    expect(screen.getByRole("button", { name: "Mostrar menú" })).toBe(toggle)
  })

  it("en celular ☰ abre el menú lateral, y ahí van el tutorial y la accesibilidad", async () => {
    const width = window.innerWidth
    window.innerWidth = 390
    try {
      vi.mocked(listAvailableScreenHelp).mockResolvedValueOnce({ help: [{ screen: "/admin/periodos", title: "Periodos", content: "Ayuda" }] })
      await act(() => screenHelpState.load())
      const user = userEvent.setup()
      await mountShell()

      expect(screen.getByRole("button", { name: "Tutorial de pantalla" })).toHaveClass("max-sm:hidden")
      expect(screen.queryByRole("button", { name: /accesibilidad/i })).toBeNull()
      expect(document.querySelector('[data-slot="accessibility-toolbar"], [data-phone-tools]')).toBeNull()

      await user.click(screen.getByRole("button", { name: "Abrir el menú" }))
      const tools = await waitFor(() => document.querySelector<HTMLElement>("[data-phone-tools]")!)
      expect(document.querySelector("header [data-app-logo]")).toHaveClass("max-sm:hidden")
      expect(within(tools.closest<HTMLElement>('[data-slot="sidebar"]')!).getByAltText("Universidad Estatal de Bolívar")).toBeInTheDocument()
      expect([...tools.querySelectorAll("button")].map((item) => item.textContent)).toEqual(["Tutorial de pantalla", "Accesibilidad"])

      await user.click(within(tools).getByRole("button", { name: "Accesibilidad" }))
      expect(await screen.findByRole("menu", { name: "Preferencias de accesibilidad" })).toBeInTheDocument()
    } finally {
      window.innerWidth = width
    }
  })

  it("en pantallas anchas la accesibilidad es un botón redondo flotante abajo a la derecha, como en la plantilla", async () => {
    const wide = vi.spyOn(window, "matchMedia").mockImplementation((query: string) => ({ matches: query.includes("min-width: 640px"), media: query, onchange: null, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false }))
    vi.mocked(listAvailableScreenHelp).mockResolvedValueOnce({ help: [{ screen: "/admin/periodos", title: "Periodos", content: "Ayuda" }] })
    await act(() => screenHelpState.load())
    await mountShell()
    const accessibility = screen.getAllByRole("button", { name: "Abrir preferencias de accesibilidad" })
    const floating = document.querySelector('[data-slot="accessibility-toolbar"]')!

    expect(accessibility).toHaveLength(1)
    expect(accessibility[0]!.closest("header")).toBeNull()
    expect(floating.contains(accessibility[0]!)).toBe(true)
    expect(floating).toHaveClass("fixed", "right-4", "bottom-4", "z-50")
    expect(accessibility[0]).toHaveClass("size-12", "rounded-full", "shadow-menu")
    expect(screen.getByRole("button", { name: "Tutorial de pantalla" }).closest("header[data-app-header]")).not.toBeNull()
    wide.mockRestore()
  })

  it("sin el asistente abierto el contenido ocupa todo el ancho", async () => {
    vi.mocked(listAvailableScreenHelp).mockResolvedValueOnce({ help: [{ screen: "/admin/periodos", title: "Periodos", content: "Ayuda" }] })
    await act(() => screenHelpState.load())
    await mountShell()
    const body = document.querySelector<HTMLElement>("#contenido [data-app-body]")!

    expect(body.className.split(" ")).toEqual(expect.arrayContaining(["contents", "xl:flex"]))
    expect(body.querySelector("[data-app-scroll]")?.textContent).toContain("Contenido")
    expect(body.querySelector("[data-assistant-dock]")!.childElementCount).toBe(0)
    expect(document.querySelector("[data-assistant-window], [data-floating-anchor]")).toBeNull()
  })

  it("el asistente abierto se ubica a la derecha del contenido, con su propio espacio", async () => {
    renderWithProviders(
      <AppSidebarLayout>
        <p>Contenido</p>
        <AssistantWindow id="assistant" open onClose={vi.fn()}>Conversación</AssistantWindow>
      </AppSidebarLayout>,
    )
    await flush()
    const body = document.querySelector<HTMLElement>("#contenido [data-app-body]")!
    const scroll = body.querySelector<HTMLElement>(":scope > [data-app-scroll]")!
    const assistant = document.querySelector<HTMLElement>('aside[aria-label="Asistente IA"]')!

    expect(body.querySelector(":scope > [data-assistant-dock]")!.contains(assistant)).toBe(true)
    expect(scroll.contains(assistant)).toBe(false)
    expect(scroll.textContent).toContain("Contenido")
    expect(scroll.textContent).not.toContain("Conversación")
    expect(scroll).toHaveClass("flex-1", "xl:min-w-0")
    expect(assistant).toHaveClass("xl:static", "xl:w-(--layout-assistant-width)")
  })

  it("en el sílabo del docente quita la ayuda", async () => {
    navigation.reset("/docente/mis-silabos/silabo-1")
    vi.mocked(listAvailableScreenHelp).mockResolvedValueOnce({ help: [{ screen: "/docente/mis-silabos/:syllabus", title: "Sílabo", content: "Ayuda" }] })
    await act(() => screenHelpState.load())
    await mountShell()
    expect(screen.queryByRole("button", { name: "Tutorial de pantalla" })).toBeNull()
  })

  it("al editar el documento de la plantilla quita el tutorial junto con la barra superior", async () => {
    vi.mocked(listAvailableScreenHelp).mockResolvedValueOnce({ help: [{ screen: "/admin/periodos", title: "Periodos", content: "Ayuda" }] })
    await act(() => screenHelpState.load())
    await mountShell()
    expect(screen.getByRole("button", { name: "Tutorial de pantalla" })).toBeInTheDocument()

    act(() => templateEditorState.setDocumentOpen(true))
    expect(screen.queryByRole("button", { name: "Tutorial de pantalla" })).toBeNull()
    act(() => templateEditorState.setDocumentOpen(false))
    expect(screen.getByRole("button", { name: "Tutorial de pantalla" })).toBeInTheDocument()
  })

  it("en el formulario de la plantilla deja la barra superior y el menú lateral; con el documento abierto, quita los dos", async () => {
    navigation.reset("/admin/plantilla-silabo/formulario")
    await mountShell()
    const header = (): Element | null => document.querySelector("header[data-app-header]")
    const sidebar = (): Element | null => document.querySelector('[data-sidebar="sidebar"]')

    expect([header() !== null, sidebar() !== null]).toEqual([true, true])
    act(() => templateEditorState.setDocumentOpen(true))
    expect([header(), sidebar()]).toEqual([null, null])

    act(() => templateEditorState.setDocumentOpen(false))
    expect([header() !== null, sidebar() !== null]).toEqual([true, true])
  })

  it("el menú de usuario no repite la entrada de accesibilidad", async () => {
    const user = userEvent.setup()
    await mountShell()
    await openUserMenu(user)
    expect(screen.queryByRole("menuitem", { name: "Accesibilidad" })).toBeNull()
  })

  it("permite alternar el tema desde el menú de usuario, no desde la barra, y conserva la preferencia", async () => {
    const user = userEvent.setup()
    await mountShell()
    expect(screen.queryByRole("button", { name: /^Tema visual/ })).toBeNull()
    await openUserMenu(user)
    const option = screen.getByRole("menuitem", { name: "Tema oscuro" })
    expect(option.className.split(" ")).not.toContain("sm:hidden")
    await user.click(option)

    expect(document.documentElement.classList.contains("dark")).toBe(true)
    expect(localStorage.getItem("silabos:tema")).toBe("dark")
  })

  it("oculta el sidebar pero deja el encabezado global durante la edición de malla", async () => {
    await mountShell()
    expect(document.querySelector('[data-sidebar="sidebar"]')).not.toBeNull()
    expect(document.querySelector('[data-sidebar="trigger"]')).not.toBeNull()

    act(() => curriculumEditorState.setOpen(true))
    expect(document.querySelector('[data-sidebar="sidebar"]')).toBeNull()
    expect(document.querySelector('[data-sidebar="trigger"]')).toBeNull()
    expect(userMenuButton()).not.toBeNull()
    expect(document.querySelector("header [data-app-logo]")).not.toBeNull()
    expect(document.body.textContent).toContain("Contenido")

    act(() => curriculumEditorState.setOpen(false))
    expect(document.querySelector('[data-sidebar="sidebar"]')).not.toBeNull()
    expect(document.querySelector('[data-sidebar="trigger"]')).not.toBeNull()
  })

  it("el plazo no va en la barra superior: va en la franja de abajo, en todas las pantallas", async () => {
    getDeadline.mockResolvedValue({ deadline: { period: "2026-2", starts_at: "2026-11-01", due_at: "2026-11-30", state: "active", days_until_start: 0, days_until_due: 7, convocation_id: null, classes_ended: false } })
    act(() => sessionState.replace({ ...administratorSession, active_role: { id: "role-2", code: "coordinador", career_id: "career-1", career_name: "Software" } }))
    await mountShell()
    const banner = (await screen.findByText(/Quedan 7 días/)).closest<HTMLElement>('[role="status"]')!

    expect(banner.dataset.tour).toBe("deadline")
    expect(banner.closest("header")).toBeNull()
    expect(banner.closest(".sm\\:hidden")).toBeNull()
    expect(document.querySelector("header[data-app-header]")!.textContent).not.toContain("7 días")
  })

  it("expone el cambio de ámbito en la barra superior solo con icono y su texto emergente; en el menú de usuario queda solo para celular", async () => {
    const user = userEvent.setup()
    await mountShell()
    const headerButton = document.querySelector<HTMLElement>('header [data-test="switch-scope"]')!
    expect(headerButton.getAttribute("aria-label")).toBe("Cambiar carrera o rol")
    expect(headerButton.textContent).toBe("")
    expect(headerButton.querySelector("svg")).toHaveClass("lucide-arrow-left-right")
    await user.hover(headerButton)
    await waitFor(() => expect(document.body.querySelector('[role="tooltip"]')).toHaveTextContent("Cambiar carrera o rol"))
    await openUserMenu(user)
    expect(document.body.textContent).toContain("Cerrar sesión")
    expect(document.body.querySelector('[data-test="switch-scope-menu"]')!.classList.contains("sm:hidden")).toBe(true)
    expect(document.body.querySelector('[data-test="switch-scope-menu"] svg')).toHaveClass("lucide-arrow-left-right")

    const logoutItem = document.body.querySelector<HTMLElement>('[data-test="logout-button"]')
    expect(logoutItem?.classList.contains("block")).toBe(false)
    expect(logoutItem?.classList.contains("flex")).toBe(true)
    expect(document.querySelector('[data-sidebar="sidebar"] [data-test="switch-scope"]')).toBeNull()

    leaveActiveRole.mockResolvedValue({ ...administratorSession, active_role: null })
    await user.click(document.body.querySelector<HTMLElement>('[data-test="switch-scope-menu"]')!)
    await flush()

    expect(navigation.pathname).toBe("/rol")
  })

  it("no presenta Administración cuando todavía no hay un rol activo", async () => {
    sessionState.replace({ ...administratorSession, active_role: null })
    const user = userEvent.setup()
    await mountShell()
    await openUserMenu(user)

    expect(document.body.querySelector('[data-test="switch-scope"]')).toBeNull()
    expect(document.body.querySelector('[data-test="switch-scope-menu"]')).toBeNull()
    expect(userMenuButton().textContent).not.toContain("Administrador")
  })

  it("pide confirmación antes de cerrar sesión y no sale si se cancela", async () => {
    logout.mockClear()
    const user = userEvent.setup()
    await mountShell()
    const openLogout = async (): Promise<void> => {
      await openUserMenu(user)
      await user.click(document.body.querySelector<HTMLElement>('[data-test="logout-button"]')!)
      await flush()
    }
    const dialog = (): HTMLElement | null => document.body.querySelector<HTMLElement>('[role="dialog"]')
    const button = (name: string): HTMLButtonElement | undefined =>
      [...dialog()!.querySelectorAll<HTMLButtonElement>("button")].find((item) => item.textContent?.trim() === name)

    await openLogout()
    expect(dialog()?.textContent).toContain("¿Cerrar sesión?")
    expect(logout).not.toHaveBeenCalled()

    await user.click(button("Cancelar")!)
    await waitFor(() => expect(dialog()).toBeNull())
    expect(logout).not.toHaveBeenCalled()
    expect(navigation.pathname).toBe("/admin/periodos")

    await openLogout()
    await user.click(button("Cerrar sesión")!)
    await flush()
    expect(logout).toHaveBeenCalledTimes(1)
    expect(sessionState.current.value).toBeNull()
    expect(navigation.pathname).toBe("/ingresar")
  })

  it("al cerrar una sesión de Keycloak lleva al cierre de la cuenta institucional", async () => {
    logout.mockResolvedValue({ logout_url: "https://auth.ueb.edu.ec/auth/realms/SAC/protocol/openid-connect/logout?id_token_hint=t" })
    try {
      const user = userEvent.setup()
      await mountShell()
      await openUserMenu(user)
      await user.click(document.body.querySelector<HTMLElement>('[data-test="logout-button"]')!)
      await flush()
      const confirm = [...document.body.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')].find((item) => item.textContent?.trim() === "Cerrar sesión")
      await user.click(confirm!)
      await flush()

      expect(navigateTo).toHaveBeenCalledWith("https://auth.ueb.edu.ec/auth/realms/SAC/protocol/openid-connect/logout?id_token_hint=t")
      expect(sessionState.current.value).toBeNull()
      expect(navigation.pathname).toBe("/admin/periodos")
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
