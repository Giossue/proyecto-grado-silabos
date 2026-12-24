import { act, fireEvent, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { AccessibilityToolbar } from "@/components/AccessibilityToolbar"
import { accessibilitySettings, initializeAccessibility } from "@/composables/useAccessibility"
import { accessibilityPanelOpen } from "@/state/accessibilityPanel"
import { renderWithProviders } from "../test/render"

const KEY = "silabos:accesibilidad"
const root = () => document.documentElement
const stored = () => JSON.parse(localStorage.getItem(KEY) ?? "null") as Record<string, unknown> | null
const trigger = () => screen.getByRole("button", { name: "Abrir preferencias de accesibilidad" })
const row = (name: string) => screen.queryByRole("menuitemcheckbox", { name }) ?? screen.getByRole("menuitem", { name })
const shortcut = (code: string, target: Element = document.body, extra: Record<string, unknown> = {}) => fireEvent.keyDown(target, { code, altKey: true, ...extra })

async function openPanel() {
  const user = userEvent.setup()
  renderWithProviders(<AccessibilityToolbar />)
  await user.click(trigger())
  return user
}

describe("panel de accesibilidad", () => {
  beforeEach(() => {
    localStorage.clear()
    initializeAccessibility()
    accessibilitySettings.reset()
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("es un botón redondo de la barra superior", () => {
    renderWithProviders(<AccessibilityToolbar />)
    expect(trigger()).toHaveClass("rounded-full")
    expect(trigger()).not.toHaveAttribute("data-floating-tool")
    expect(trigger().textContent).toBe("")
    expect(trigger()).toHaveAttribute("aria-keyshortcuts", "Alt+J")
  })

  it("en celular se abre desde el menú lateral, sin botón en la barra, y al cerrarse el foco vuelve a ☰", async () => {
    renderWithProviders(<><button data-menu-button>Abrir el menú</button><AccessibilityToolbar inMenu /></>)
    expect(screen.queryByRole("button", { name: "Abrir preferencias de accesibilidad" })).toBeNull()

    act(() => { accessibilityPanelOpen.value = true })
    fireEvent.keyDown(await screen.findByRole("menu", { name: "Preferencias de accesibilidad" }), { key: "Escape" })
    await waitFor(() => expect(screen.getByText("Abrir el menú")).toHaveFocus())
  })

  it("el botón flotante se corre a la izquierda del panel lateral para no tapar sus botones", () => {
    renderWithProviders(<AccessibilityToolbar floating />)

    expect(document.querySelector('[data-slot="accessibility-toolbar"]')).toHaveClass(
      "[body:has([data-assistant-window])_&]:xl:right-[calc(var(--layout-assistant-width)+1rem)]",
    )
  })

  it("muestra las secciones, las opciones y los atajos de la plantilla en orden", async () => {
    await openPanel()
    const menu = screen.getByRole("menu", { name: "Preferencias de accesibilidad" })
    expect(menu).toHaveTextContent("Tamaño del texto115%")
    expect(menu).toHaveTextContent("Colores")
    const rows = [...menu.querySelectorAll<HTMLElement>('[role^="menuitem"]')]
    expect(rows.map((element) => element.querySelector("[data-label]")?.textContent)).toEqual([
      "Reducir texto", "Aumentar texto", "Deuteranopia", "Protanopia", "Tritanopia", "Alto contraste",
      "Fuente legible", "Texto espaciado", "Reducir efectos", "Restablecer",
    ])
    expect(rows.map((element) => element.getAttribute("aria-keyshortcuts"))).toEqual([
      "Alt+ArrowDown", "Alt+ArrowUp", "Alt+C", "Alt+C", "Alt+C", "Alt+C", "Alt+M", "Alt+E", "Alt+X", "Alt+R",
    ])
    expect(menu.querySelectorAll('[role="separator"]')).toHaveLength(3)
    expect([...menu.querySelectorAll("kbd")].map((key) => key.textContent).join(" ")).toBe("Alt ↓ Alt ↑ Alt C Alt M Alt E Alt X Alt R")
  })

  it("empieza en 115 % y cambia el tamaño del texto de 80 % a 150 % de cinco en cinco, lo guarda y no cierra el panel", async () => {
    const user = await openPanel()
    expect(screen.getByRole("menu")).toHaveTextContent("115%")
    await user.click(row("Aumentar texto"))
    expect(screen.getByRole("menu")).toHaveTextContent("120%")
    expect(root().style.getPropertyValue("--font-scale")).toBe("1.2")
    expect(stored()).toMatchObject({ fontScale: 1.2 })
    for (let step = 0; step < 6; step++) await user.click(row("Aumentar texto"))
    expect(stored()).toMatchObject({ fontScale: 1.5 })
    expect(row("Aumentar texto")).toHaveAttribute("aria-disabled", "true")
    for (let step = 0; step < 14; step++) await user.click(row("Reducir texto"))
    expect(stored()).toMatchObject({ fontScale: 0.8 })
    expect(row("Reducir texto")).toHaveAttribute("aria-disabled", "true")
  })

  it.each([
    ["Deuteranopia", "deuteranopia"],
    ["Protanopia", "protanopia"],
    ["Tritanopia", "tritanopia"],
    ["Alto contraste", "high-contrast"],
  ])("aplica %s, lo marca y lo quita al pulsarlo otra vez", async (label, theme) => {
    const user = await openPanel()
    await user.click(row(label))
    expect(root()).toHaveAttribute("data-a11y-theme", theme)
    expect(stored()).toMatchObject({ theme })
    expect(row(label)).toHaveAttribute("aria-checked", "true")
    await user.click(row(label))
    expect(root()).not.toHaveAttribute("data-a11y-theme")
    expect(stored()).toMatchObject({ theme: "default" })
  })

  it.each([
    ["Fuente legible", "readingMode", "data-a11y-reading-mode", "true"],
    ["Texto espaciado", "textSpacing", "data-a11y-text-spacing", "true"],
    ["Reducir efectos", "reduceEffects", "data-motion", "none"],
  ])("activa y desactiva %s y lo guarda", async (label, key, attribute, value) => {
    const user = await openPanel()
    await user.click(row(label))
    expect(root()).toHaveAttribute(attribute, value)
    expect(stored()).toMatchObject({ [key]: true })
    expect(row(label)).toHaveAttribute("aria-checked", "true")
    await user.click(row(label))
    expect(root().getAttribute(attribute)).not.toBe(value)
    expect(stored()).toMatchObject({ [key]: false })
  })

  it("no ofrece la lectura de texto: ni la opción ni Alt + L", async () => {
    await openPanel()
    expect(screen.queryByText("Lectura de texto")).toBeNull()
    shortcut("KeyL")
    expect(stored()?.speech).toBeUndefined()
    expect(screen.queryByText("Lectura de texto activada.")).toBeNull()
  })

  it("restablece todo, borra lo guardado y cierra el panel", async () => {
    accessibilitySettings.update({ fontScale: 1.3, theme: "tritanopia", readingMode: true, textSpacing: true, reduceEffects: true })
    const user = await openPanel()
    await user.click(row("Restablecer"))
    expect(accessibilitySettings.value).toEqual({ fontScale: 1.15, theme: "default", readingMode: false, textSpacing: false, reduceEffects: false })
    expect(localStorage.getItem(KEY)).toBeNull()
    expect(root()).not.toHaveAttribute("data-a11y-theme")
    expect(screen.queryByRole("menu")).toBeNull()
  })

  it("responde a todos los atajos con Alt", () => {
    renderWithProviders(<AccessibilityToolbar />)
    shortcut("ArrowUp")
    shortcut("ArrowUp")
    shortcut("ArrowDown")
    expect(accessibilitySettings.value.fontScale).toBe(1.2)
    const themes = ["deuteranopia", "protanopia", "tritanopia", "high-contrast", "default"]
    for (const theme of themes) {
      shortcut("KeyC")
      expect(accessibilitySettings.value.theme).toBe(theme)
    }
    shortcut("KeyM")
    shortcut("KeyE")
    shortcut("KeyX")
    expect(accessibilitySettings.value).toMatchObject({ readingMode: true, textSpacing: true, reduceEffects: true })
    shortcut("KeyR")
    expect(accessibilitySettings.value).toMatchObject({ fontScale: 1.15, readingMode: false, textSpacing: false, reduceEffects: false })
  })

  it("abre y cierra el panel con Alt+J", async () => {
    renderWithProviders(<AccessibilityToolbar />)
    shortcut("KeyJ")
    expect(await screen.findByRole("menu", { name: "Preferencias de accesibilidad" })).toBeInTheDocument()
    shortcut("KeyJ", screen.getByRole("menu"))
    expect(screen.queryByRole("menu")).toBeNull()
  })

  it("no responde a los atajos mientras se escribe ni con Control o Meta", () => {
    renderWithProviders(<><AccessibilityToolbar /><input aria-label="campo" /><textarea aria-label="área" /><div contentEditable suppressContentEditableWarning data-testid="editor"><p>texto</p></div></>)
    for (const target of [screen.getByLabelText("campo"), screen.getByLabelText("área"), screen.getByText("texto")]) {
      expect(shortcut("KeyM", target)).toBe(true)
    }
    shortcut("KeyM", document.body, { ctrlKey: true })
    shortcut("KeyM", document.body, { metaKey: true })
    fireEvent.keyDown(document.body, { code: "KeyM" })
    expect(accessibilitySettings.value.readingMode).toBe(false)
    expect(shortcut("KeyM")).toBe(false)
  })
})
