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
  attachToolbarMenuClickEvent: ReturnType<typeof vi.fn>
}

const CODE = readFileSync(join(process.cwd(), "public/onlyoffice-campos/campos.js"), "utf8")
const CONFIG = JSON.parse(readFileSync(join(process.cwd(), "public/onlyoffice-campos/config.json"), "utf8")) as { guid: string; variations: Array<{ events: string[] }> }
const FIELDS = [
  { clave: "formulario:unidades", nombre: "Unidades", seccion: "6. Distribución" },
  { clave: "formulario:caracterizacion", nombre: "Caracterización", seccion: "2. Descripción" },
  { clave: "sistema:universidad", nombre: "Nombre de la universidad" },
]
const ROOM = "\u00a0".repeat(4)
const [ENTER, ESCAPE, DOWN] = [13, 27, 40] as const

const start = () => {
  document.body.innerHTML = '<div id="lista"></div>'
  const sheet = { before: "" }
  const plugin = { guid: CONFIG.guid, executeMethod: vi.fn((_name: string, _args: unknown[], done?: (written: string) => void) => done?.(sheet.before)), callCommand: vi.fn((_command: () => void, _close: boolean, _redraw: boolean, done?: () => void) => done?.()), attachToolbarMenuClickEvent: vi.fn() } as unknown as Plugin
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
  const pick = (key: string) => (plugin.attachToolbarMenuClickEvent.mock.calls[0]![1] as (key: string) => void)(key)
  const erase = (before: string) => {
    sheet.before = before
    plugin.event_onInputHelperClear()
    settle()
  }
  return { plugin, scope, tell, calls, write, erase, pick }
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

  it("al escribir «{{» muestra los campos por su sección, y se reducen con lo que sigue, sin importar tildes ni mayúsculas", () => {
    const { tell, calls, write } = start()
    tell({ campos: "lista", lista: FIELDS })

    write("{")
    expect(calls("ShowInputHelper")).toEqual([])
    write("Nombre: {{")
    expect(shown()).toEqual(["# 6. Distribución", "> Unidades", "# 2. Descripción", "  Caracterización", "# Datos del sistema", "  Nombre de la universidad"])
    expect(calls("ShowInputHelper")).toHaveLength(1)
    write("Nombre: {{UNI")
    expect(shown()).toEqual(["# 6. Distribución", "> Unidades", "# Datos del sistema", "  Nombre de la universidad"])
    write("Nombre: {{caracterizacion")
    expect(shown()).toEqual(["# 2. Descripción", "> Caracterización"])
    write("Nombre: {{distri")
    expect(shown()).toEqual(["# 6. Distribución", "> Unidades"])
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

    expect(scope.campo).toEqual({ clave: '{"clave":"sistema:universidad"}', nombre: "Nombre de la universidad", texto: `${ROOM}Nombre de la universidad`, espacio: ROOM, escrito: "{{uni", glifos: {} })
    expect(plugin.callCommand).toHaveBeenCalledOnce()
    expect(calls("UnShowInputHelper")).toHaveLength(1)
  })

  it("una marca se ve como una X, con su nombre completo en el menú", () => {
    const { plugin, scope, tell, write } = start()
    tell({ campos: "lista", lista: [{ clave: "formulario:becas=Sí", nombre: "Becas: X en «Sí»", seccion: "1. Identidad", texto: "X" }] })
    write("{{becas")
    expect(shown()).toEqual(["# 1. Identidad", "> Becas: X en «Sí»"])
    plugin.event_onKeyDown({ keyCode: ENTER })
    expect(scope.campo).toMatchObject({ clave: '{"clave":"formulario:becas=Sí"}', nombre: "Becas: X en «Sí»", texto: "X" })
  })

  const drawTable = (tabla: { columnas: number[]; filas: number; celdas: Record<string, unknown>[] }, aviso?: { clave: string; texto: string }): string[] => {
    const { plugin, tell, write } = start()
    tell({ campos: "lista", lista: [{ clave: "formulario:libros", nombre: "Libros", tabla, aviso }] })
    write("{{lib")
    plugin.event_onKeyDown({ keyCode: ENTER })

    const said: string[] = []
    const note = (entry: string) => void said.push(entry)
    const blank = (extra: Record<string, unknown>): unknown => new Proxy(extra, { get: (held, name) => held[name as string] ?? (() => undefined) })
    const paragraph = (place: string) => blank({ AddText: (text: string) => (note(`${place} texto ${text}`), blank({})), AddInlineLvlSdt: (control: { tag: string }) => note(`${place} campo ${control.tag}`), SetJc: (side: string) => note(`${place} alinea ${side}`) })
    const cell = (place: string) => blank({ place, GetContent: () => blank({ GetElement: () => paragraph(place), GetElementsCount: () => 1, Push: () => undefined }) })
    const drawn = {
      GetCell: (row: number, column: number) => cell(`${row}:${column}`),
      SetTableTitle: (title: string) => note(`se llama ${title}`),
      MergeCells: (joined: Array<{ place: string }>) => (note(`une ${joined.map(({ place }) => place).join(" ")}`), cell("unida")),
    }
    const run = blank({ GetText: () => "{{lib", GetTextPr: () => ({}), GetParentParagraph: () => blank({ GetAllDrawingObjects: () => [] }), SetText: (text: string) => note(`queda «${text}»`) })
    vi.stubGlobal("Api", {
      GetDocument: () => blank({ GetCurrentRun: () => run, InsertContent: (blocks: unknown[]) => note(blocks.map((placed) => (placed === dressed ? "pone la tabla" : "pone el letrero")).join(" y ")) }),
      CreateTable: (rows: number, columns: number) => (note(`tabla de ${rows} por ${columns}`), dressed),
      CreateParagraph: () => paragraph("otro renglón"),
      CreateInlineLvlSdt: () => {
        const control: Record<string, unknown> = { SetTag: (tag: string) => void (control.tag = tag) }
        return blank(control)
      },
    })
    const dressed = blank(drawn)
    ;(plugin.callCommand.mock.calls[0]![0] as () => void)()
    vi.unstubAllGlobals()
    return said
  }

  it.each([
    ["sola", undefined],
    ["con un letrero que dice cuándo sale", { clave: "sistema:aviso:libros", texto: "Si hay libros" }],
  ])("una tabla del formulario se dibuja en la hoja %s, con su texto, sus celdas combinadas y un campo por cada celda que se llena", (_name, aviso) => {
    const tabla = {
      columnas: [60, 40],
      filas: 2,
      celdas: [
        { fila: 0, columna: 0, filas: 1, columnas: 2, renglones: [[{ texto: "Autor" }], [{ texto: "y título" }]] },
        { fila: 1, columna: 0, filas: 1, columnas: 1, renglones: [[{ clave: "libros/autor", nombre: "Autor" }]] },
        { fila: 1, columna: 1, filas: 1, columnas: 1, renglones: [[]] },
      ],
    }
    expect(drawTable(tabla, aviso)).toEqual(["queda «»", "tabla de 2 por 2", 'se llama {"clave":"formulario:libros"}', "0:0 texto Autor", "otro renglón texto y título", '1:0 campo {"clave":"formulario:libros/autor"}', "une 0:0 0:1", ...(aviso ? ['otro renglón campo {"clave":"sistema:aviso:libros"}', "pone el letrero y pone la tabla"] : ["pone la tabla"])])
  })

  it("cada renglón de una celda sigue la alineación del Formulario: justificado es «both» en Word y a la izquierda no se toca", () => {
    const tabla = {
      columnas: [60, 40, 40],
      filas: 2,
      celdas: [
        { fila: 0, columna: 0, filas: 1, columnas: 2, alineacion: "center", renglones: [[{ texto: "Autor" }], [{ texto: "y título" }]] },
        { fila: 0, columna: 2, filas: 1, columnas: 1, renglones: [[{ texto: "Año" }]] },
        { fila: 1, columna: 0, filas: 1, columnas: 1, alineacion: "right", renglones: [[{ clave: "libros/autor", nombre: "Autor" }]] },
        { fila: 1, columna: 1, filas: 1, columnas: 1, alineacion: "justify", renglones: [[{ texto: "Resumen" }], [{ clave: "libros/resumen", nombre: "Resumen" }]] },
        { fila: 1, columna: 2, filas: 1, columnas: 1, renglones: [[]] },
      ],
    }
    expect(drawTable(tabla).filter((entry) => entry.includes(" alinea "))).toEqual(["0:0 alinea center", "otro renglón alinea center", "1:0 alinea right", "1:1 alinea both", "otro renglón alinea both"])
  })

  describe("el logo de la facultad", () => {
    const LOGO = { clave: "sistema:logo_facultad", nombre: "Logo de la facultad", imagen: { origen: "/plantilla/logo-facultad.png", marca: "logo_facultad", ancho: 5, alto: 1.5 } }
    const blank = (extra: Record<string, unknown>): unknown => new Proxy(extra, { get: (held, name) => held[name as string] ?? (() => undefined) })
    const inserted = async ({ drawings = 0, inCell = false }) => {
      vi.useRealTimers()
      vi.stubGlobal("fetch", vi.fn(async () => ({ blob: async () => new Blob(["png"], { type: "image/png" }) })))
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
      const { plugin, scope, tell, write } = start()
      tell({ campos: "lista", lista: [LOGO] })
      write("{{logo")
      plugin.event_onKeyDown({ keyCode: ENTER })
      vi.useRealTimers()
      await vi.waitFor(() => expect(plugin.callCommand).toHaveBeenCalledOnce())

      const said: string[] = []
      const note = (entry: string) => void said.push(entry)
      const image = blank({ SetDescription: (mark: string) => note(`marca ${mark}`), SetWrappingStyle: (style: string) => note(`va ${style}`), SetHorAlign: (from: string, side: string) => note(`${from} ${side}`) })
      const paragraph = blank({ GetAllDrawingObjects: () => Array.from({ length: drawings }), GetParentTableCell: () => (inCell ? {} : null), AddElement: () => note("parte el renglón") })
      const run = blank({ GetText: () => "Antes {{logo", GetParentParagraph: () => paragraph, GetPosInParent: () => 0, Copy: () => blank({}), SetText: (text: string) => note(`queda «${text}»`) })
      vi.stubGlobal("Api", {
        GetDocument: () => blank({ GetCurrentRun: () => run, MoveCursorLeft: (count: number) => note(`borra ${count}`), GetRangeBySelect: () => blank({}), InsertContent: () => note("pone la imagen") }),
        CreateImage: (source: string, width: number, height: number) => (note(`imagen ${source.slice(0, 15)} de ${width / 360000} por ${height / 360000}`), image),
        CreateRun: () => blank({}),
        CreateParagraph: () => blank({}),
      })
      ;(plugin.callCommand.mock.calls[0]![0] as () => void)()
      vi.unstubAllGlobals()
      expect(scope.campo).toMatchObject({ escrito: "{{logo", nombre: "Logo de la facultad" })
      return said
    }

    it("pone la imagen de muestra, marcada y suelta a la derecha, para moverla", async () => {
      expect(await inserted({})).toEqual(["imagen data:image/png; de 5 por 1.5", "marca logo_facultad", "va inFront", "margin right", "queda «Antes »", "parte el renglón", "parte el renglón"])
    })

    it("en una celda va dentro de ella", async () => {
      expect(await inserted({ inCell: true })).toEqual(["imagen data:image/png; de 5 por 1.5", "marca logo_facultad", "queda «Antes »", "parte el renglón", "parte el renglón"])
    })

    it("si el renglón ya tiene una imagen, no reescribe su texto, para no borrarla", async () => {
      expect(await inserted({ drawings: 1 })).toEqual(["imagen data:image/png; de 5 por 1.5", "marca logo_facultad", "va inFront", "margin right", "borra 6", "pone la imagen"])
    })
  })

  describe("el botón «Variables» de la cinta", () => {
    type Item = { id: string; text: string; icons: string; items?: Item[] }
    const buttonOf = (calls: (name: string) => unknown[][]): Item & Record<string, unknown> => (calls("AddToolbarMenuItem").at(-1)![0] as { tabs: { id: string; items: Item[] }[] }).tabs[0]!.items[0]! as Item & Record<string, unknown>

    it("va en «Inicio», con un submenú por sección y otro con los datos del sistema, y se actualiza con la lista", () => {
      const { plugin, tell, calls } = start()
      expect(calls("AddToolbarMenuItem")).toEqual([])
      tell({ campos: "lista", lista: FIELDS })

      expect(calls("AddToolbarMenuItem")[0]![0]).toMatchObject({ guid: plugin.guid, tabs: [{ id: "home", items: [{ type: "big-button", text: "Variables" }] }] })
      expect(buttonOf(calls).items!.map(({ text, items }) => [text, ...items!.map((item) => item.text)])).toEqual([["6. Distribución", "Unidades"], ["2. Descripción", "Caracterización"], ["Datos del sistema", "Nombre de la universidad"]])

      tell({ campos: "lista", lista: FIELDS.slice(0, 1) })
      expect(buttonOf(calls).items!.map(({ text }) => text)).toEqual(["6. Distribución"])
    })

    it("cada icono existe en claro y en oscuro", () => {
      const { tell, calls } = start()
      tell({ campos: "lista", lista: FIELDS })
      const button = buttonOf(calls)
      const icons = new Set([button.icons, ...button.items!.flatMap(({ icons, items }) => [icons, ...items!.map((item) => item.icons)])])
      expect(icons.size).toBe(3)
      for (const icon of icons) for (const tone of ["light", "dark"]) expect(readFileSync(join(process.cwd(), "public/onlyoffice-campos", icon.replace("%theme-type%(light|dark)", tone).replace("%extension%(svg)", "svg")), "utf8")).toContain("<svg")
    })

    it("al elegir una la pone sin buscar «{{», y una que ya no existe no hace nada", () => {
      const { plugin, scope, tell, pick } = start()
      tell({ campos: "lista", lista: FIELDS })
      expect(plugin.attachToolbarMenuClickEvent).toHaveBeenCalledExactlyOnceWith("variable", expect.any(Function))
      pick("formulario:borrada")
      expect(plugin.callCommand).not.toHaveBeenCalled()

      pick("sistema:universidad")
      expect(scope.campo).toMatchObject({ clave: '{"clave":"sistema:universidad"}', escrito: "" })
    })

    it.each([
      ["donde está el cursor, sin tocar lo escrito", false, ["la pone en el cursor"]],
      ["después de la variable si el cursor está dentro de una", true, ["sale de la variable", "la pone en el cursor"]],
    ])("la pone %s", (_name, inside, expected) => {
      const { plugin, tell, pick } = start()
      tell({ campos: "lista", lista: FIELDS })
      pick("sistema:universidad")
      const said: string[] = []
      const blank = (extra: Record<string, unknown>): unknown => new Proxy(extra, { get: (held, name) => held[name as string] ?? (() => undefined) })
      const run = blank({ GetText: () => "Texto con {{ de antes", GetTextPr: () => ({}), GetParentParagraph: () => blank({ GetAllDrawingObjects: () => [] }), SetText: (text: string) => said.push(`queda «${text}»`) })
      vi.stubGlobal("Api", {
        GetDocument: () => blank({ GetCurrentRun: () => run, GetCurrentContentControl: () => (inside ? { MoveCursorOutside: (after: boolean) => said.push(after ? "sale de la variable" : "va antes") } : null), MoveCursorLeft: () => said.push("borra"), InsertContent: (_blocks: unknown[], inline: boolean) => said.push(inline ? "la pone en el cursor" : "parte el renglón") }),
        CreateInlineLvlSdt: () => blank({}),
        CreateParagraph: () => blank({}),
      })
      ;(plugin.callCommand.mock.calls[0]![0] as () => void)()
      vi.unstubAllGlobals()
      expect(said).toEqual(expected)
    })
  })

  it("con un clic también lo pone", () => {
    const { scope, tell, write } = start()
    tell({ campos: "lista", lista: FIELDS })
    write("{{")
    document.querySelectorAll(".campo")[1]!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }))

    expect(scope.campo).toEqual({ clave: '{"clave":"formulario:caracterizacion"}', nombre: "Caracterización", texto: `${ROOM}Caracterización`, espacio: ROOM, escrito: "{{", glifos: {} })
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

  it("ONLYOFFICE le avisa de lo que se escribe, de las teclas y del botón", () => {
    expect(CONFIG.variations[0]!.events).toEqual(["onInputHelperInput", "onInputHelperClear", "onKeyDown", "onToolbarMenuClick"])
  })
})
