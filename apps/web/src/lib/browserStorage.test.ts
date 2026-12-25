import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { preferencesScript } from "@/lib/preferencesScript"
import { checklistSeen, rememberChecklist } from "@/lib/seenChecklists"
import { recordActivity } from "@/lib/sessionActivity"
import { sessionState } from "@/state/session"

const start = (): void => void new Function(preferencesScript)()

describe("lo que se guarda en el navegador", () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => {
    vi.unstubAllGlobals()
    localStorage.clear()
    document.documentElement.className = ""
  })

  it("las preferencias de antes pasan a su nombre nuevo sin perderse", () => {
    localStorage.setItem("appearance", "dark")
    localStorage.setItem("curriculum-zoom", "0.5")
    localStorage.setItem("silabos-tema-editor", "theme-ueb")
    localStorage.setItem("tutoriales-sin-sonido", "1")
    document.cookie = "appearance=dark;path=/"
    start()
    expect({ ...localStorage }).toEqual({ "silabos:tema": "dark", "silabos:malla-zoom": "0.5", "silabos:tema-editor": "theme-ueb", "silabos:tutoriales-sin-sonido": "1" })
    expect(document.cookie).not.toContain("appearance")
    expect(document.documentElement.classList.contains("dark")).toBe(true)
  })

  it("no pisa una preferencia elegida después del cambio de nombre", () => {
    localStorage.setItem("appearance", "dark")
    localStorage.setItem("silabos:tema", "light")
    start()
    expect({ ...localStorage }).toEqual({ "silabos:tema": "light" })
  })

  it("las listas vistas quedan en una sola entrada, con las veinte últimas", () => {
    localStorage.setItem("setup-checklist-seen:u1:r1", "1")
    localStorage.setItem("setup-checklist-seen:u1:r2", "1")
    start()
    expect(Object.keys(localStorage)).toEqual(["silabos:lista-vista"])
    expect(checklistSeen("u1:r1") && checklistSeen("u1:r2")).toBe(true)
    for (let index = 0; index < 20; index += 1) rememberChecklist(`u2:${index}`)
    expect(checklistSeen("u1:r1")).toBe(false)
    expect(checklistSeen("u2:0") && checklistSeen("u2:19")).toBe(true)
  })

  it("al salir se borran la hora de actividad y la copia de la plantilla, no el programa del editor", async () => {
    const names = ["document_editor_static_10", "document_editor_dynamic_10"]
    const remove = vi.fn(async () => true)
    vi.stubGlobal("caches", { keys: async () => names, delete: remove })
    recordActivity("s1", Date.now(), true)
    sessionState.clear()
    await vi.waitFor(() => expect(remove).toHaveBeenCalledTimes(1))
    expect(remove).toHaveBeenCalledWith("document_editor_dynamic_10")
    expect(localStorage.getItem("silabos:ultima-actividad")).toBeNull()
  })
})
