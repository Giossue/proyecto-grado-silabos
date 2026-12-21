import { render } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { ShellSkeleton } from "@/components/ShellSkeleton"

const current = { path: "/coordinacion/revision/cola" }

vi.mock("next/navigation", () => ({ usePathname: () => current.path }))

describe("ShellSkeleton", () => {
  it("en una pantalla con sesión pinta menú, cabecera y franja sin datos de la persona", () => {
    current.path = "/coordinacion/revision/cola"
    const { container } = render(<ShellSkeleton />)

    expect(container.querySelector("[data-app-header]")).not.toBeNull()
    expect(container.querySelector("[data-notice-skeleton]")).not.toBeNull()
    expect(container.querySelector("a, button")).toBeNull()
  })

  it.each(["/ingresar", "/rol", "/visor-pdf", "/verificar/firma/abc"])("en %s, que no lleva menú, no pinta nada", (path) => {
    current.path = path
    const { container } = render(<ShellSkeleton />)

    expect(container).toBeEmptyDOMElement()
  })
})
