import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { accessibilitySettings, initializeAccessibility } from "@/composables/useAccessibility"
import { sessionState } from "@/state/session"

describe("accesibilidad", () => {
  beforeEach(() => {
    localStorage.clear()
    initializeAccessibility()
  })

  it("aplica y recuerda las preferencias", () => {
    accessibilitySettings.update({ theme: "high-contrast", fontScale: 1.3 })

    expect(document.documentElement.dataset.a11yTheme).toBe("high-contrast")
    expect(document.documentElement.style.getPropertyValue("--font-scale")).toBe("1.3")
    expect(JSON.parse(localStorage.getItem("silabos:accesibilidad") ?? "{}")).toMatchObject({ theme: "high-contrast", fontScale: 1.3 })

    initializeAccessibility()
    expect(accessibilitySettings.value.fontScale).toBe(1.3)
  })

  it("ignora valores guardados que no son válidos", () => {
    localStorage.setItem("silabos:accesibilidad", JSON.stringify({ fontScale: "grande", theme: "rosa", readingMode: "sí", textSize: "999" }))
    initializeAccessibility()
    expect(accessibilitySettings.value).toEqual({ fontScale: 1.15, theme: "default", readingMode: false, textSpacing: false, reduceEffects: false, speech: false })

    localStorage.setItem("silabos:accesibilidad", JSON.stringify({ fontScale: 9 }))
    initializeAccessibility()
    expect(accessibilitySettings.value.fontScale).toBe(1.5)

    localStorage.setItem("silabos:accesibilidad", "{roto")
    initializeAccessibility()
    expect(accessibilitySettings.value.fontScale).toBe(1.15)

    localStorage.setItem("silabos:accesibilidad", JSON.stringify({ fontScale: 1 }))
    initializeAccessibility()
    expect(accessibilitySettings.value.fontScale).toBe(1)
  })

  it.each([
    ["100", 1],
    ["115", 1.2],
    ["130", 1.3],
    ["150", 1.5],
  ])("convierte el tamaño de texto anterior %s", (textSize, fontScale) => {
    localStorage.setItem("silabos:accesibilidad", JSON.stringify({ textSize }))
    initializeAccessibility()
    expect(accessibilitySettings.value.fontScale).toBe(fontScale)
  })

  it("convierte las preferencias anteriores en las del panel, que se pueden apagar", () => {
    localStorage.setItem("silabos:accesibilidad", JSON.stringify({ highContrast: true, textSize: "130", noMotion: true, dyslexia: true }))
    initializeAccessibility()

    expect(accessibilitySettings.value).toEqual({ fontScale: 1.3, theme: "high-contrast", readingMode: true, textSpacing: true, reduceEffects: true, speech: false })
    expect(document.documentElement.dataset.motion).toBe("none")
    expect(document.documentElement.dataset.a11yReadingMode).toBe("true")

    accessibilitySettings.update({ readingMode: false })
    const saved = JSON.parse(localStorage.getItem("silabos:accesibilidad") ?? "{}")
    expect(Object.keys(saved).sort()).toEqual(["fontScale", "readingMode", "reduceEffects", "speech", "textSpacing", "theme"])
    initializeAccessibility()
    expect(accessibilitySettings.value.readingMode).toBe(false)
  })
})

describe("solo en el navegador", () => {
  afterEach(() => {
    sessionState.clear()
    vi.restoreAllMocks()
  })

  it("guarda los cambios en el navegador sin llamar al servidor", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch")
    localStorage.clear()
    initializeAccessibility()
    accessibilitySettings.update({ theme: "high-contrast", readingMode: true })
    accessibilitySettings.reset()
    accessibilitySettings.update({ fontScale: 1.5 })

    expect(JSON.parse(localStorage.getItem("silabos:accesibilidad") ?? "{}")).toMatchObject({ fontScale: 1.5, theme: "default" })
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it("conserva las preferencias del navegador al iniciar y cerrar sesión", () => {
    localStorage.clear()
    initializeAccessibility()
    accessibilitySettings.update({ theme: "high-contrast", fontScale: 1.3 })

    sessionState.replace({
      user: { id: "u1", name: "Ana", email: "a@x.test", email_verified: true, can_edit_identity: false, accessibility: { high_contrast: false, text_size: "100", no_motion: false, dyslexia: true } } as never,
      active_role: null,
      available_roles: [],
    })
    expect(accessibilitySettings.value).toMatchObject({ theme: "high-contrast", fontScale: 1.3, readingMode: false })

    sessionState.clear()
    expect(accessibilitySettings.value).toMatchObject({ theme: "high-contrast", fontScale: 1.3 })
    expect(JSON.parse(localStorage.getItem("silabos:accesibilidad") ?? "{}")).toMatchObject({ theme: "high-contrast", fontScale: 1.3 })
  })
})

describe("movimiento del sistema", () => {
  it("reduce el movimiento cuando lo pide el sistema, sin marcar ni guardar la opción", async () => {
    const listeners: Array<(event: MediaQueryListEvent) => void> = []
    const matchMedia = vi.spyOn(window, "matchMedia").mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn((type: string, listener: (event: MediaQueryListEvent) => void) => {
        if (type === "change" && query === "(prefers-reduced-motion: reduce)") listeners.push(listener)
      }),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }) as unknown as MediaQueryList)
    localStorage.clear()
    vi.resetModules()
    const fresh = await import("@/composables/useAccessibility")
    fresh.initializeAccessibility()
    const system = (matches: boolean) => listeners.forEach((listener) => listener({ matches } as MediaQueryListEvent))

    system(true)
    expect(document.documentElement.dataset.motion).toBe("none")
    expect(fresh.accessibilitySettings.value.reduceEffects).toBe(false)
    expect(localStorage.getItem("silabos:accesibilidad")).toBeNull()

    system(false)
    expect(document.documentElement.dataset.motion).toBe("normal")
    fresh.accessibilitySettings.update({ reduceEffects: true })
    system(false)
    expect(document.documentElement.dataset.motion).toBe("none")

    fresh.accessibilitySettings.reset()
    expect(localStorage.getItem("silabos:accesibilidad")).toBeNull()
    expect(document.documentElement.dataset.motion).toBe("normal")
    matchMedia.mockRestore()
  })
})

describe("varias pestañas", () => {
  it("aplica lo que otra pestaña guarda o restablece sin volver a guardarlo", () => {
    localStorage.clear()
    initializeAccessibility()
    const fromOtherTab = (value: string | null): void => {
      if (value === null) localStorage.removeItem("silabos:accesibilidad")
      else localStorage.setItem("silabos:accesibilidad", value)
      window.dispatchEvent(new StorageEvent("storage", { key: "silabos:accesibilidad", newValue: value }))
    }

    fromOtherTab(JSON.stringify({ theme: "high-contrast", fontScale: 1.3, textSpacing: true }))
    expect(accessibilitySettings.value).toMatchObject({ theme: "high-contrast", fontScale: 1.3, textSpacing: true })
    expect(document.documentElement.dataset.a11yTheme).toBe("high-contrast")

    fromOtherTab(null)
    expect(accessibilitySettings.value).toMatchObject({ theme: "default", fontScale: 1.15, textSpacing: false })
    expect(document.documentElement.dataset.a11yTheme).toBeUndefined()
    expect(localStorage.getItem("silabos:accesibilidad")).toBeNull()
  })
})
