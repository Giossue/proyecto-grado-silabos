import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { rememberHeader } from "@/lib/headerMemory"
import { preferencesScript } from "@/lib/preferencesScript"

const root = document.documentElement
let resized: () => void
const disconnect = vi.fn()

const headerWith = (html: string, width: number): HTMLDivElement => {
  const actions = document.createElement("div")
  actions.innerHTML = html
  for (const menu of actions.querySelectorAll<HTMLElement>("[data-user-menu]")) Object.defineProperty(menu, "offsetWidth", { value: width })
  return actions
}

describe("la forma de la barra superior entre recargas", () => {
  beforeEach(() => {
    localStorage.clear()
    root.removeAttribute("style")
    delete root.dataset.headerExtras
    vi.stubGlobal("ResizeObserver", class {
      constructor(callback: () => void) { resized = callback }
      observe = vi.fn()
      disconnect = disconnect
    })
  })

  afterEach(() => vi.unstubAllGlobals())

  it("recuerda el ancho del botón de usuario y los íconos opcionales, sin ningún dato de la persona, y los aplica antes de pintar", () => {
    const stop = rememberHeader(headerWith('<button data-test="switch-scope"></button><button data-setup-checklist=""></button><button data-user-menu="">Ada Persona</button>', 171))
    resized()

    expect(localStorage.getItem("silabos:barra")).toBe('{"user":171,"extras":["scope","checklist"]}')
    new Function(preferencesScript)()
    expect(root.style.getPropertyValue("--header-user-width")).toBe("171px")
    expect(root.dataset.headerExtras).toBe("scope checklist")
    stop?.()
    expect(disconnect).toHaveBeenCalled()
  })

  it("no guarda nada mientras la barra no se ve, y un valor dañado no cambia nada", () => {
    rememberHeader(headerWith('<button data-user-menu=""></button>', 0))
    resized()
    expect(localStorage.getItem("silabos:barra")).toBeNull()
    expect(rememberHeader(null)).toBeUndefined()

    for (const saved of ["{roto", "null", '{"user":"ancho"}', '{"extras":["scope"]}']) {
      localStorage.setItem("silabos:barra", saved)
      new Function(preferencesScript)()
      expect(root.style.getPropertyValue("--header-user-width"), saved).toBe("")
      expect(root.dataset.headerExtras, saved).toBeUndefined()
    }
  })
})
