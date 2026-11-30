import { screen } from "@testing-library/react"
import { beforeEach, describe, expect, it } from "vitest"
import { AppearanceToggle } from "@/components/AppearanceToggle"
import { DARK_MODE_AVAILABLE, initializeTheme, updateAppearance } from "@/composables/useAppearance"
import { preferencesScript } from "@/lib/preferencesScript"
import { renderWithProviders } from "@/test/render"

describe("modo oscuro oculto por ahora", () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.classList.remove("dark")
  })

  it("no ofrece el selector de tema", () => {
    expect(DARK_MODE_AVAILABLE).toBe(false)
    renderWithProviders(<AppearanceToggle />)
    expect(screen.queryByRole("button", { name: /Oscuro/ })).toBeNull()
    expect(document.body.textContent).not.toContain("Oscuro")
  })

  it("quien lo tenía guardado vuelve al tema claro, sin perder lo guardado", () => {
    localStorage.setItem("appearance", "dark")
    new Function(preferencesScript)()
    expect(document.documentElement).not.toHaveClass("dark")
    initializeTheme()
    expect(document.documentElement).not.toHaveClass("dark")
    updateAppearance("dark")
    expect(document.documentElement).not.toHaveClass("dark")
  })
})
