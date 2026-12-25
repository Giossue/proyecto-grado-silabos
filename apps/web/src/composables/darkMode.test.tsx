import { act, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it } from "vitest"
import { AppearanceToggle } from "@/components/AppearanceToggle"
import { initializeTheme, updateAppearance } from "@/composables/useAppearance"
import { preferencesScript } from "@/lib/preferencesScript"
import { renderWithProviders } from "@/test/render"

describe("tema oscuro a elección", () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.classList.remove("dark")
    act(() => updateAppearance("light"))
    localStorage.clear()
  })

  it("el selector ofrece el oscuro, lo aplica, lo guarda y vuelve al claro", async () => {
    const user = userEvent.setup()
    renderWithProviders(<AppearanceToggle />)

    await user.click(screen.getByRole("button", { name: "Tema visual: Claro. Cambiar a Oscuro" }))
    expect(document.documentElement).toHaveClass("dark")
    expect(localStorage.getItem("silabos:tema")).toBe("dark")
    expect(document.cookie).not.toContain("appearance")

    await user.click(screen.getByRole("button", { name: "Tema visual: Oscuro. Cambiar a Claro" }))
    expect(document.documentElement).not.toHaveClass("dark")
    expect(localStorage.getItem("silabos:tema")).toBe("light")
  })

  it("quien eligió el oscuro lo tiene antes de pintar y al iniciar", () => {
    localStorage.setItem("silabos:tema", "dark")
    new Function(preferencesScript)()
    expect(document.documentElement).toHaveClass("dark")

    document.documentElement.classList.remove("dark")
    initializeTheme()
    expect(document.documentElement).toHaveClass("dark")
  })

  it("sin elección guardada entra en claro", () => {
    new Function(preferencesScript)()
    expect(document.documentElement).not.toHaveClass("dark")
    initializeTheme()
    expect(document.documentElement).not.toHaveClass("dark")
  })
})
