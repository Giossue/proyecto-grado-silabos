import { act, render, waitFor } from "@testing-library/react"
import { createRef } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import TemplateWordEditor, { type WordEditorHandle } from "@/components/domain/configuration/TemplateWordEditor"
import { OFFICE_KEYS } from "@/components/domain/configuration/templateOfficeKeys"
import { OFFICE_STYLES } from "@/components/domain/configuration/templateOfficeStyles"
import { createWrapper } from "@/test/render"
import type { TemplateForm } from "@silabos/shared/schemas/templateForm"

type Events = { onDocumentReady: () => void; onDocumentStateChange: (event: { data: boolean }) => void; onDownloadAs: (event: { data: { url: string } }) => void; onError: () => void }
type Opened = { id: string; config: Record<string, unknown> & { events: Events } }

const office = vi.hoisted(() => ({ opened: [] as unknown[], downloadAs: vi.fn(), destroyEditor: vi.fn() }))
const openTemplateEditor = vi.hoisted(() => vi.fn())
vi.mock("@/api/template", () => ({ openTemplateEditor }))

const FIELDS = [{ clave: "formulario:unidades", nombre: "Unidades" }]
const FORM = { secciones: [{ clave: "datos", titulo: "Datos", preguntas: [] }] } as unknown as TemplateForm
const opened = (): Opened => office.opened.at(-1) as Opened

const mount = async (props: Partial<Parameters<typeof TemplateWordEditor>[0]> = {}) => {
  const handleRef = createRef<WordEditorHandle>()
  const all = { templateId: "oficial", fields: FIELDS, form: FORM, onChange: vi.fn(), onSave: vi.fn(), handleRef, ...props }
  const view = render(<TemplateWordEditor {...all} />, { wrapper: createWrapper() })
  await waitFor(() => expect(office.opened).toHaveLength(1))
  return { ...all, view }
}

beforeEach(() => {
  office.opened = []
  openTemplateEditor.mockResolvedValue({ script: "/onlyoffice/api.js", configuracion: { documentType: "word", token: "firmado" } })
  window.DocsAPI = {
    DocEditor: class {
      downloadAs = office.downloadAs
      destroyEditor = office.destroyEditor
      constructor(id: string, config: Record<string, unknown>) {
        office.opened.push({ id, config })
        document.getElementById(id)!.replaceWith(Object.assign(document.createElement("iframe"), { id }))
      }
    },
  }
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
  delete window.DocsAPI
  localStorage.clear()
})

describe("TemplateWordEditor", () => {
  it("abre ONLYOFFICE con la configuración firmada por el servidor y lo cierra al salir", async () => {
    const { view } = await mount()

    expect(openTemplateEditor).toHaveBeenCalledExactlyOnceWith("oficial", FORM)
    expect(opened().config).toMatchObject({ documentType: "word", token: "firmado", width: "100%", height: "100%" })
    view.unmount()
    expect(office.destroyEditor).toHaveBeenCalledOnce()
  })

  it("pide la hoja con el formulario del borrador al abrirla, sin volver a pedirla si el formulario cambia, y da la clave de la hoja", async () => {
    openTemplateEditor.mockResolvedValue({ script: "/onlyoffice/api.js", configuracion: { documentType: "word", token: "firmado", document: { key: "hoja-1" } } })
    const { view, handleRef, ...props } = await mount()
    view.rerender(<TemplateWordEditor {...props} handleRef={handleRef} form={{ secciones: [] }} />)

    expect(openTemplateEditor).toHaveBeenCalledExactlyOnceWith("oficial", FORM)
    expect(office.opened).toHaveLength(1)
    expect(handleRef.current!.documentKey()).toBe("hoja-1")
  })

  it("sin clave en la configuración no da ninguna", async () => {
    const { handleRef } = await mount()
    expect(handleRef.current!.documentKey()).toBeNull()
  })

  it("oculta en la hoja el logo, el usuario, el nombre del archivo y «Dibujar», «Referencias», «Colaboración» y «Protección»", async () => {
    const { view } = await mount()
    const frame = view.container.querySelector("iframe")!
    frame.contentDocument!.body.innerHTML = ["ins", "draw", "links", "review", "protect"].map((tab) => `<li class="ribtab"><a data-tab="${tab}"></a></li>`).join("") + '<div class="btn-current-user"></div><div id="rib-doc-name"></div><div class="toolbar"><div class="logo"></div></div>'
    frame.dispatchEvent(new Event("load"))

    const shown = [...frame.contentDocument!.querySelectorAll<HTMLElement>(".ribtab")].filter((tab) => frame.contentWindow!.getComputedStyle(tab).display !== "none")
    expect(shown.map((tab) => tab.querySelector("a")!.dataset.tab)).toEqual(["ins"])
    for (const part of [".btn-current-user", "#rib-doc-name", ".logo"]) expect(frame.contentWindow!.getComputedStyle(frame.contentDocument!.querySelector(part)!).display).toBe("none")
  })

  it("avisa cada cambio, y guardar dentro de la hoja guarda la plantilla", async () => {
    const { onChange, onSave } = await mount()
    const { events } = opened().config

    act(() => events.onDocumentStateChange({ data: true }))
    expect(onChange).toHaveBeenCalledOnce()
    expect(onSave).not.toHaveBeenCalled()
    act(() => events.onDocumentStateChange({ data: false }))
    expect(onSave).toHaveBeenCalledOnce()
  })

  it.each([
    ["Ctrl+Z", (page: Document) => page.body.dispatchEvent(new KeyboardEvent("keydown", { key: "z", ctrlKey: true, bubbles: true }))],
    ["Ctrl+Y", (page: Document) => page.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Y", ctrlKey: true, bubbles: true }))],
    ["el botón «Deshacer»", (page: Document) => page.querySelector("#slot-btn-undo button")!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }))],
  ])("volver a lo guardado con %s no guarda ni avisa; guardar después sí", async (_name, undo) => {
    const { onSave, onRestore } = await mount({ onRestore: vi.fn() })
    const { events } = opened().config
    const frame = document.querySelector("iframe")!
    const page = frame.contentDocument!
    page.body.innerHTML = '<span id="slot-btn-undo"><button></button></span>'
    frame.dispatchEvent(new Event("load"))

    act(() => events.onDocumentStateChange({ data: true }))
    undo(page)
    act(() => events.onDocumentStateChange({ data: false }))
    expect(onRestore).toHaveBeenCalledOnce()
    expect(onSave).not.toHaveBeenCalled()

    page.body.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }))
    act(() => events.onDocumentStateChange({ data: true }))
    page.body.dispatchEvent(new KeyboardEvent("keydown", { key: "s", ctrlKey: true, bubbles: true }))
    act(() => events.onDocumentStateChange({ data: false }))
    expect(onSave).toHaveBeenCalledOnce()
    expect(onRestore).toHaveBeenCalledOnce()
  })

  it.each([
    ["Ctrl+G", (page: Document) => page.body.dispatchEvent(new KeyboardEvent("keydown", { key: "g", ctrlKey: true, bubbles: true }))],
    ["«Guardar»", (page: Document) => page.querySelector("#slot-btn-save button")!.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }))],
  ])("deshacer antes de que ONLYOFFICE confirme lo guardado con %s no pierde ese guardado, y deshacer después no guarda", async (_name, save) => {
    const { onSave, onRestore } = await mount({ onRestore: vi.fn() })
    const { events } = opened().config
    const frame = document.querySelector("iframe")!
    const page = frame.contentDocument!
    page.body.innerHTML = '<span id="slot-btn-save"><button></button></span>'
    frame.dispatchEvent(new Event("load"))
    const undo = () => page.body.dispatchEvent(new KeyboardEvent("keydown", { key: "z", ctrlKey: true, bubbles: true }))

    act(() => events.onDocumentStateChange({ data: true }))
    save(page)
    undo()
    act(() => events.onDocumentStateChange({ data: false }))
    expect(onSave).toHaveBeenCalledOnce()
    expect(onRestore).not.toHaveBeenCalled()

    save(page)
    act(() => events.onDocumentStateChange({ data: true }))
    undo()
    act(() => events.onDocumentStateChange({ data: false }))
    expect(onSave).toHaveBeenCalledOnce()
    expect(onRestore).toHaveBeenCalledOnce()
  })

  it("da el .docx con lo último escrito, y deja la hoja como guardada sin volver a guardar", async () => {
    const { handleRef, onSave } = await mount()
    const { events } = opened().config
    const fetched = vi.fn(async () => new Response("docx"))
    vi.stubGlobal("fetch", fetched)
    const plugin = { postMessage: vi.fn() }
    act(() => {
      window.dispatchEvent(new MessageEvent("message", { origin: window.location.origin, source: plugin as unknown as Window, data: { campos: "pide" } }))
    })
    expect(await handleRef.current!.exportDocument()).toBeNull()

    act(() => {
      events.onDocumentReady()
      events.onDocumentStateChange({ data: true })
    })
    office.downloadAs.mockImplementation(() => events.onDownloadAs({ data: { url: "http://otro.sitio/onlyoffice/cache/files/output.docx?md5=x" } }))
    const file = await handleRef.current!.exportDocument()

    expect(office.downloadAs).toHaveBeenCalledExactlyOnceWith("docx")
    expect(fetched).toHaveBeenCalledExactlyOnceWith("/onlyoffice/cache/files/output.docx?md5=x")
    expect(await file!.text()).toBe("docx")
    expect(plugin.postMessage).toHaveBeenLastCalledWith({ campos: "guardado" }, window.location.origin)

    act(() => events.onDocumentStateChange({ data: false }))
    expect(onSave).not.toHaveBeenCalled()
    act(() => events.onDocumentStateChange({ data: true }))
    act(() => events.onDocumentStateChange({ data: false }))
    expect(onSave).toHaveBeenCalledOnce()
  })

  it("si el .docx no se puede traer, lo dice en vez de guardar otra cosa", async () => {
    const { handleRef } = await mount()
    const { events } = opened().config
    vi.stubGlobal("fetch", vi.fn(async () => new Response("", { status: 410 })))
    act(() => events.onDocumentReady())
    office.downloadAs.mockImplementation(() => events.onDownloadAs({ data: { url: "/onlyoffice/x" } }))

    await expect(handleRef.current!.exportDocument()).rejects.toThrow("El editor de Word no respondió")
  })

  it("da los campos a su complemento cuando los pide y cada vez que cambian, y a nadie más", async () => {
    const { view, handleRef, ...props } = await mount()
    const plugin = { postMessage: vi.fn() }
    const ask = (origin: string, data: unknown) => act(() => void window.dispatchEvent(new MessageEvent("message", { origin, source: plugin as unknown as Window, data })))

    ask("https://otro.sitio", { campos: "pide" })
    ask(window.location.origin, "otra cosa")
    ask(window.location.origin, null)
    expect(plugin.postMessage).not.toHaveBeenCalled()
    ask(window.location.origin, { campos: "pide" })
    expect(plugin.postMessage).toHaveBeenLastCalledWith({ campos: "lista", lista: FIELDS }, window.location.origin)

    const more = [...FIELDS, { clave: "sistema:carrera", nombre: "Carrera" }]
    view.rerender(<TemplateWordEditor {...props} fields={more} handleRef={handleRef} />)
    expect(plugin.postMessage).toHaveBeenLastCalledWith({ campos: "lista", lista: more }, window.location.origin)
  })

  it("«Archivo» queda con lo que se usa: guardar y descargar en Word o PDF", () => {
    const entries = ["return", "save", "download", "print", "protect", "info", "settings", "suggest"]
    document.body.innerHTML = `<div id="file-menu-panel"><li class="devider devider-small"></li>${entries.map((entry) => `<li id="fm-btn-${entry}"></li>`).join("")}<li class="devider"></li></div><div id="panel-saveas">${["DOCX 65", "PDF 513", "ODT 67", "PDFA 521", "TXT 69"].map((name) => `<div class="format-item"><button aria-label="${name.split(" ")[0]}" format="${name.split(" ")[1]}"></button></div>`).join("")}<div class="divider"></div></div>`
    const hidden = OFFICE_STYLES.split("\n").map((rule) => rule.replace(/ \{.*$/, ""))
    const shown = (selector: string) => [...document.querySelectorAll(selector)].filter((part) => !hidden.some((rule) => part.matches(rule)))

    expect(shown("[id^=fm-btn]").map(({ id }) => id)).toEqual(["fm-btn-return", "fm-btn-save", "fm-btn-download"])
    expect(shown(".format-item").map((item) => item.firstElementChild!.getAttribute("aria-label"))).toEqual(["DOCX", "PDF"])
    expect(shown(".devider, .divider")).toHaveLength(1)
  })

  it("«Insertar» pierde los botones que no se usan, sin dejar grupos vacíos", () => {
    const group = (...slots: string[]) => `<div class="group">${slots.map((slot) => `<span class="btn-slot" ${slot.startsWith("#") ? `id="${slot.slice(1)}"` : `data-slot="${slot}"`}></span>`).join("")}</div>`
    const separator = '<div class="separator long"></div>'
    document.body.innerHTML = [group("tabla"), separator, group("#slot-btn-instext", "#slot-btn-dropcap", "#slot-btn-text-from-file"), separator, group("#slot-btn-insequation", "simbolo"), separator, group("#slot-btn-controls")].join("")
    const hidden = OFFICE_STYLES.split("\n").map((rule) => rule.replace(/ \{.*$/, ""))
    const shown = [...document.body.children].filter((part) => !hidden.some((rule) => part.matches(rule)))

    expect(shown.map((part) => part.className)).toEqual(["group", "separator long", "group", "separator long", "group"])
    expect(shown.flatMap((part) => [...part.children]).filter((slot) => !hidden.some((rule) => slot.matches(rule))).map((slot) => slot.id || slot.getAttribute("data-slot"))).toEqual(["tabla", "slot-btn-text-from-file", "simbolo"])
  })

  it("«Texto de archivo» importa un Word de la computadora, no de una dirección ni de otro almacenamiento", () => {
    document.body.innerHTML = '<span id="slot-btn-text-from-file"><ul class="dropdown-menu"><li>local</li><li>url</li><li>almacenamiento</li></ul></span>'
    const hidden = OFFICE_STYLES.split("\n").map((rule) => rule.replace(/ \{.*$/, ""))

    expect([...document.querySelectorAll("li")].filter((entry) => !hidden.some((rule) => entry.matches(rule))).map((entry) => entry.textContent)).toEqual(["local"])
  })

  it("deja un solo buscar, el de la barra izquierda", () => {
    expect(OFFICE_STYLES).toContain("#slot-btn-search { display: none !important; }")
    expect(OFFICE_STYLES).not.toContain("#left-btn-searchbar")
  })

  it("«Inicio» va sin «Reemplazar»: ya está en el buscar de la izquierda", () => {
    expect(OFFICE_STYLES).toContain("#slot-btn-replace { display: none !important; }")
    expect(OFFICE_STYLES).toContain(".group:has(#slot-btn-replace) { display: none !important; }")
    expect(OFFICE_STYLES).not.toContain("#slot-btn-select-all")
  })

  it("la lista de estilos no ofrece crear otros", () => {
    expect(OFFICE_STYLES).toContain(".save-style-container { display: none !important; }")
  })

  it("abre en la fila de pestañas de la hoja un lugar para «Volver», antes de «Archivo», en cuanto aparece, y lo cierra al salir", async () => {
    const onBack = vi.fn()
    const { view } = await mount({ onBack })
    const frame = view.container.querySelector("iframe")!
    frame.dispatchEvent(new Event("load"))
    expect(onBack).not.toHaveBeenCalled()

    const page = frame.contentDocument!
    page.body.innerHTML = '<div class="toolbar"><div class="box-tabs"><section class="tabs"><ul><li class="ribtab"></li></ul></section></div></div>'
    await waitFor(() => expect(onBack).toHaveBeenCalledOnce())
    const sections = [...page.querySelectorAll(".box-tabs > section")]
    expect([sections[0].contains(onBack.mock.calls[0][0] as HTMLElement), sections[1].querySelector(".ribtab") !== null]).toEqual([true, true])

    view.unmount()
    expect(onBack).toHaveBeenLastCalledWith(null)
  })

  it("«Vista» conserva el tema y las reglas, sin lo que ya está abajo, lo que esconde partes de la pantalla ni los macros", () => {
    const group = (...slots: string[]) => `<div class="group">${slots.map((slot) => `<div class="elset"><span id="slot-${slot}"></span></div>`).join("")}</div>`
    const separator = (kind = "") => `<div class="separator long ${kind}"></div>`
    document.body.innerHTML = [group("btn-navigation"), separator(), group("btn-zoom-100", "btn-multiple-pages"), separator(), group("btn-interface-theme"), separator("separator-theme"), group("chk-toolbar", "chk-statusbar"), group("chk-leftmenu", "chk-rightmenu"), separator("separator-rulers"), group("chk-rulers"), separator("macro"), group("btn-macros"), group("btn-macro-start", "btn-macro-pause")].join("")
    const hidden = OFFICE_STYLES.split("\n").map((rule) => rule.replace(/ \{.*$/, ""))
    const shown = [...document.body.children].filter((part) => !hidden.some((rule) => part.matches(rule)))

    expect(shown.map((part) => (part.className === "group" ? [...part.querySelectorAll("span")].map(({ id }) => id).join(" ") : "|"))).toEqual(["slot-btn-interface-theme", "|", "slot-chk-rulers"])
  })

  it("abre la hoja con los atajos de Word en español que deja el navegador, sin los de lo que se quitó y sin barras escondidas", async () => {
    for (const panel of ["de-compact-toolbar", "de-hidden-status", "de-hidden-leftmenu", "de-hidden-rightmenu"]) localStorage.setItem(panel, "1")
    localStorage.setItem("de-shortcuts", JSON.stringify({ 7: [] }))
    await mount()

    const keys = Object.values(JSON.parse(localStorage.getItem("de-shortcuts")!) as Record<string, { type: string; keyCode: number; ctrlKey: boolean; altKey: boolean; shiftKey: boolean; isHidden: boolean }[]>).flat()
    expect(keys).toEqual(Object.values(OFFICE_KEYS).flat())
    const combination = ({ keyCode, ctrlKey, altKey, shiftKey }: (typeof keys)[number]) => [keyCode, ctrlKey, altKey, shiftKey].join()
    expect(new Set(keys.map(combination)).size).toBe(keys.length)
    const named = (hidden: boolean) => keys.filter(({ isHidden }) => isHidden === hidden).map(({ type, keyCode, ctrlKey, altKey, shiftKey }) => `${type} ${ctrlKey ? "Ctrl+" : ""}${altKey ? "Alt+" : ""}${shiftKey ? "Mayús+" : ""}${keyCode < 91 ? String.fromCharCode(keyCode) : keyCode}`)
    expect(named(true)).toEqual(["CopyFormat Ctrl+Alt+C", "PasteFormat Ctrl+Alt+V", "LeftPara Ctrl+L", "InsertEndnoteNow Ctrl+Alt+D", "InsertFootnoteNow Ctrl+Alt+F", "InsertEquation Alt+187"])
    expect(named(false)).toEqual(["Save Ctrl+G", "InsertHyperlink Ctrl+Alt+K", "EditSelectAll Ctrl+E", "Italic Ctrl+K", "Underline Ctrl+S", "IncreaseFontSize Ctrl+Mayús+226", "IncreaseFontSize Ctrl+Mayús+190", "DecreaseFontSize Ctrl+226", "DecreaseFontSize Ctrl+Mayús+188", "RightPara Ctrl+D", "LeftPara Ctrl+Q"])
    expect(Object.keys(localStorage).filter((key) => /^de-(compact|hidden)/.test(key))).toEqual([])
  })

  it("el doble clic en una pestaña no esconde la barra; en lo demás sigue igual", async () => {
    const { view } = await mount()
    const frame = view.container.querySelector("iframe")!
    const page = frame.contentDocument!
    page.body.innerHTML = '<ul><li class="ribtab"><a data-tab="home"></a></li><li class="otro"><a></a></li></ul>'
    frame.dispatchEvent(new Event("load"))
    const heard = vi.fn()
    page.querySelector("ul")!.addEventListener("dblclick", heard)
    const double = (part: string) => page.querySelector(part)!.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }))

    double(".ribtab a")
    expect(heard).not.toHaveBeenCalled()
    double(".otro a")
    expect(heard).toHaveBeenCalledOnce()
  })

  it("la rueda del ratón desplaza el submenú largo de «Variables», no la hoja", async () => {
    await mount()
    const frame = document.querySelector("iframe")!
    const page = frame.contentDocument!
    page.body.innerHTML = '<div class="toolbar"><span class="btn-slot"><i class="icon-custom"></i><div class="dropdown-submenu"><ul class="dropdown-menu"><li><a>Ciclo</a></li></ul></div></span></div><div id="hoja"></div>'
    frame.dispatchEvent(new Event("load"))
    const sheet = vi.fn()
    page.body.addEventListener("wheel", sheet)
    const turn = (part: string) => page.querySelector(part)!.dispatchEvent(new WheelEvent("wheel", { deltaY: 40, bubbles: true, cancelable: true }))

    turn(".dropdown-menu a")
    expect(page.querySelector(".dropdown-menu")!.scrollTop).toBe(40)
    expect(sheet).not.toHaveBeenCalled()
    turn("#hoja")
    expect(sheet).toHaveBeenCalledOnce()
  })

  it("si ONLYOFFICE no abre, lo dice", async () => {
    const { view } = await mount()
    act(() => opened().config.events.onError())
    expect(view.container.textContent).toContain("No se pudo abrir el editor del documento")
  })

  it("si el servidor no da el editor, lo dice", async () => {
    openTemplateEditor.mockRejectedValue(new Error("503"))
    const view = render(<TemplateWordEditor templateId="oficial" fields={[]} form={FORM} onChange={vi.fn()} />, { wrapper: createWrapper() })
    await waitFor(() => expect(view.container.textContent).toContain("No se pudo abrir el editor del documento"))
    expect(office.opened).toEqual([])
  })
})
