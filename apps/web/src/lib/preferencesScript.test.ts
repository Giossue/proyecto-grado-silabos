import { beforeEach, describe, expect, it } from "vitest"
import { preferencesScript } from "@/lib/preferencesScript"

const root = document.documentElement
const run = (stored: string | null) => {
  if (stored !== null) localStorage.setItem("silabos:accesibilidad", stored)
  new Function(preferencesScript)()
}

describe("preferencias antes de pintar", () => {
  beforeEach(() => {
    localStorage.clear()
    root.removeAttribute("style")
    root.className = ""
    for (const key of Object.keys(root.dataset)) delete root.dataset[key]
  })

  it("aplica las preferencias del panel", () => {
    run(JSON.stringify({ fontScale: 0.8, theme: "protanopia", readingMode: true, textSpacing: true, reduceEffects: true }))
    expect(root.style.getPropertyValue("--font-scale")).toBe("0.8")
    expect({ ...root.dataset }).toEqual({ a11yTheme: "protanopia", a11yReadingMode: "true", a11yTextSpacing: "true", motion: "none" })
  })

  it("convierte las preferencias anteriores", () => {
    run(JSON.stringify({ highContrast: true, textSize: "115", noMotion: true, dyslexia: true }))
    expect(root.style.getPropertyValue("--font-scale")).toBe("1.2")
    expect({ ...root.dataset }).toEqual({ a11yTheme: "high-contrast", a11yReadingMode: "true", a11yTextSpacing: "true", motion: "none" })
  })

  it.each([null, "{roto", JSON.stringify({ fontScale: "x", theme: "rosa" })])("no aplica nada si lo guardado no sirve (%s)", (stored) => {
    run(stored)
    expect(root.style.getPropertyValue("--font-scale")).toBe("1.15")
    expect({ ...root.dataset }).toEqual({ motion: "normal" })
  })

  it("marca el menú contraído antes de pintar, solo si se dejó así", () => {
    document.cookie = "sidebar_state=false; path=/"
    run(null)
    expect(root.dataset.sidebarStart).toBe("collapsed")
    delete root.dataset.sidebarStart
    document.cookie = "sidebar_state=true; path=/"
    run(null)
    expect(root.dataset.sidebarStart).toBeUndefined()
    document.cookie = "sidebar_state=; path=/; max-age=0"
  })
})
