import { screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { PageFrame } from "@/components/domain/PageFrame"
import { renderWithProviders } from "@/test/render"

vi.mock("next/navigation", () => ({ usePathname: () => "/admin/usuarios", useSearchParams: () => new URLSearchParams(), useRouter: () => ({ push: vi.fn() }) }))

const header = (): Element => document.querySelector('[data-tour="page-header"]')!

describe("cabecera de página", () => {
  it("muestra solo el título, sin icono ni línea de descripción", () => {
    renderWithProviders(<PageFrame title="Usuarios y roles">contenido</PageFrame>)
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Usuarios y roles")
    expect(header().querySelector("svg")).toBeNull()
    expect(header().querySelector("p")).toBeNull()
  })

  it("mientras carga reserva solo el título", () => {
    renderWithProviders(<PageFrame title="Usuarios y roles" loading />)
    expect(document.querySelector('[data-skeleton="page-title"]')).not.toBeNull()
    expect(document.querySelector('[data-skeleton="page-icon"]')).toBeNull()
    expect(document.querySelector('[data-skeleton="page-description"]')).toBeNull()
  })

  it("en celular los botones son los normales, con su texto y a la vista, no uno redondo que flota", () => {
    renderWithProviders(
      <PageFrame title="Usuarios y roles" actions={<><button type="button">Más acciones</button><button type="button">Crear cuenta</button></>}>
        contenido
      </PageFrame>,
    )
    const actions = header().querySelector('[data-tour="page-actions"]')!
    expect([...actions.children].map((item) => item.textContent)).toEqual(["Más acciones", "Crear cuenta"])
    expect(actions.className).not.toMatch(/fixed|hidden/)
    expect(screen.queryByRole("button", { name: /acciones de la pantalla/ })).toBeNull()
  })

  it("mientras carga, el título gris mide lo mismo que el título", () => {
    renderWithProviders(<PageFrame title="Usuarios y roles" loading />)
    const title = screen.getByRole("heading", { level: 1, name: "Usuarios y roles" })
    expect(title.parentElement).toHaveAttribute("data-skeleton", "page-title")
    expect(title).toHaveClass("text-transparent")
  })

  it("si las herramientas no caben junto al título, bajan a otra línea en vez de taparlo", () => {
    renderWithProviders(
      <PageFrame title="Notificaciones" tools={<button type="button">Marcar todas como leídas</button>}>
        contenido
      </PageFrame>,
    )
    const titleBlock = screen.getByRole("heading", { level: 1 }).closest('[data-tour="page-header"] > div')!
    expect(header().classList.contains("flex-wrap")).toBe(true)
    expect(titleBlock.classList.contains("min-w-min")).toBe(true)
    expect(titleBlock.classList.contains("min-w-0")).toBe(false)
  })

  it("conserva la línea de datos de las pantallas de detalle, también mientras carga", () => {
    renderWithProviders(<PageFrame title="Álgebra" description="Software · Docente de muestra" />)
    expect(header().querySelector("p")!.textContent).toBe("Software · Docente de muestra")
    renderWithProviders(<PageFrame title="" description="" loading />)
    expect(document.querySelector('[data-skeleton="page-description"]')).not.toBeNull()
  })
})
