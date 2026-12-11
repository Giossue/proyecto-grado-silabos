import { readFileSync } from "node:fs"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

type Plugin = Record<string, unknown> & {
  guid: string
  init: () => void
  executeMethod: ReturnType<typeof vi.fn>
  callCommand: ReturnType<typeof vi.fn>
  event_onInputHelperInput: (data: { text: string; add?: boolean }) => void
  event_onInputHelperClear: () => void
  event_onKeyDown: (data: { keyCode: number }) => void
}

const CODE = readFileSync(join(process.cwd(), "public/onlyoffice-campos/campos.js"), "utf8")
const CONFIG = JSON.parse(readFileSync(join(process.cwd(), "public/onlyoffice-campos/config.json"), "utf8")) as { guid: string; variations: Array<{ events: string[] }> }
const FIELDS = [
  { clave: "formulario:unidades", nombre: "Unidades" },
  { clave: "formulario:caracterizacion", nombre: "Caracterización" },
  { clave: "sistema:universidad", nombre: "Nombre de la universidad" },
]
const [ENTER, ESCAPE, DOWN] = [13, 27, 40] as const

const start = () => {
  document.body.innerHTML = '<div id="lista"></div>'
  const sheet = { before: "" }
  const plugin = { guid: CONFIG.guid, executeMethod: vi.fn((_name: string, _args: unknown[], done?: (written: string) => void) => done?.(sheet.before)), callCommand: vi.fn((_command: () => void, _close: boolean, _redraw: boolean, done?: () => void) => done?.()) } as unknown as Plugin
  const scope: Record<string, unknown> = {}
  Object.assign(window, { Asc: { plugin, scope } })
  window.eval(CODE)
  const tell = (data: unknown, origin = window.location.origin) => window.dispatchEvent(new MessageEvent("message", { origin, source: window, data }))
  const calls = (name: string) => plugin.executeMethod.mock.calls.filter(([method]) => method === name).map(([, args]) => args as unknown[])
  const settle = () => vi.advanceTimersByTime(100)
  const write = (before: string) => {
    sheet.before = before
    plugin.event_onInputHelperInput({ text: before.split(" ").at(-1)! })
    settle()
  }
  const erase = (before: string) => {
    sheet.before = before
    plugin.event_onInputHelperClear()
    settle()
  }
  return { plugin, scope, tell, calls, write, erase }
}

const shown = () => [...document.querySelectorAll("#lista > div")].map((item) => `${item.className === "origen" ? "# " : item.getAttribute("aria-selected") === "true" ? "> " : "  "}${item.textContent}`)

describe("el menú de campos de la hoja de Word", () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn()
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("pide los campos a la página al empezar", () => {
    const { plugin } = start()
    const asked = vi.spyOn(window.top!, "postMessage").mockImplementation(() => undefined)
    plugin.init()
    expect(asked).toHaveBeenCalledExactlyOnceWith({ campos: "pide" }, window.location.origin)
    asked.mockRestore()
  })

  it("al escribir «{{» muestra los campos por su origen, y se reducen con lo que sigue, sin importar tildes ni mayúsculas", () => {
    const { tell, calls, write } = start()
    tell({ campos: "lista", lista: FIELDS })

    write("{")
    expect(calls("ShowInputHelper")).toEqual([])
    write("Nombre: {{")
    expect(shown()).toEqual(["# Respuestas del formulario", "> Unidades", "  Caracterización", "# Datos del sistema", "  Nombre de la universidad"])
    expect(calls("ShowInputHelper")).toHaveLength(1)
    write("Nombre: {{UNI")
    expect(shown()).toEqual(["# Respuestas del formulario", "> Unidades", "# Datos del sistema", "  Nombre de la universidad"])
    write("Nombre: {{caracterizacion")
    expect(shown()).toEqual(["# Respuestas del formulario", "> Caracterización"])
    write("Nombre: {{zzz")
    expect(calls("UnShowInputHelper")).toHaveLength(1)
  })

  it("sigue abierto al escribir espacios o borrar, y encuentra por palabras sueltas", () => {
    const { tell, calls, write, erase } = start()
    tell({ campos: "lista", lista: FIELDS })

    write("{{")
    write("{{nombre ")
    erase("{{nombre uni")
    expect(shown()).toEqual(["# Datos del sistema", "> Nombre de la universidad"])
    write("{{nombre unix")
    expect(calls("UnShowInputHelper")).toHaveLength(1)
    erase("{{nombre uni")
    expect(shown()).toEqual(["# Datos del sistema", "> Nombre de la universidad"])
    expect(calls("ShowInputHelper")).toHaveLength(4)
    erase("Otro renglón")
    expect(calls("UnShowInputHelper")).toHaveLength(2)
  })

  it("con las flechas y Enter pone el campo en lugar de lo escrito", () => {
    const { plugin, scope, tell, calls, write } = start()
    tell({ campos: "lista", lista: FIELDS })
    write("Antes {{uni")
    plugin.event_onKeyDown({ keyCode: DOWN })
    expect(shown().at(-1)).toBe("> Nombre de la universidad")
    plugin.event_onKeyDown({ keyCode: ENTER })

    expect(scope.campo).toEqual({ clave: '{"clave":"sistema:universidad"}', nombre: "Nombre de la universidad", escrito: "{{uni" })
    expect(plugin.callCommand).toHaveBeenCalledOnce()
    expect(calls("UnShowInputHelper")).toHaveLength(1)
  })

  it("con un clic también lo pone", () => {
    const { scope, tell, write } = start()
    tell({ campos: "lista", lista: FIELDS })
    write("{{")
    document.querySelectorAll(".campo")[1]!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }))

    expect(scope.campo).toEqual({ clave: '{"clave":"formulario:caracterizacion"}', nombre: "Caracterización", escrito: "{{" })
  })

  it("Esc lo cierra, y sin el menú abierto las teclas siguen en la hoja", () => {
    const { plugin, tell, calls, write } = start()
    tell({ campos: "lista", lista: FIELDS })
    write("{{")
    plugin.event_onKeyDown({ keyCode: ESCAPE })
    plugin.event_onKeyDown({ keyCode: ENTER })

    expect(calls("UnShowInputHelper")).toHaveLength(1)
    expect(plugin.callCommand).not.toHaveBeenCalled()
  })

  it("no toma campos de otro sitio", () => {
    const { tell, calls, write } = start()
    tell({ campos: "lista", lista: FIELDS }, "https://otro.sitio")
    write("{{")
    expect(calls("ShowInputHelper")).toEqual([])
  })

  it("al guardar la página, deja la hoja como guardada", () => {
    const { plugin, tell } = start()
    tell({ campos: "guardado" })
    expect(plugin.callCommand).toHaveBeenCalledOnce()
  })

  it("ONLYOFFICE le avisa de lo que se escribe y de las teclas", () => {
    expect(CONFIG.variations[0]!.events).toEqual(["onInputHelperInput", "onInputHelperClear", "onKeyDown"])
  })
})
