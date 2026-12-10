import { act, render } from "@testing-library/react"
import { Schema } from "@tiptap/pm/model"
import { EditorState, type Plugin, type Transaction } from "@tiptap/pm/state"
import { useImperativeHandle, type Ref } from "react"
import { describe, expect, it, vi } from "vitest"
import TemplateWordEditor from "@/components/domain/configuration/TemplateWordEditor"

type ToolbarButton = { name: string; tooltip?: string; label?: string; command: () => Promise<void> | void }
type BuilderProps = { document?: { mode?: string }; onReady?: () => void; onFieldsChange?: (fields: unknown[]) => void; toolbar?: { selector?: string; groups?: Record<string, string[]>; customButtons?: ToolbarButton[] }; ref?: Ref<unknown> }

const builder = vi.hoisted(() => ({ props: [] as BuilderProps[], superdoc: null as unknown, activeEditor: { commands: { setImage: (() => true) as (attrs: Record<string, unknown>) => boolean } } }))

vi.mock("superdoc/style.layered.css", () => ({}))
vi.mock("@superdoc-dev/template-builder", () => ({
  default: function TemplateBuilderDouble(props: BuilderProps) {
    builder.props.push(props)
    useImperativeHandle(props.ref, () => ({ getSuperDoc: () => builder.superdoc ?? { activeEditor: { presentationEditor: { getActiveEditor: () => builder.activeEditor } } } }))
    return (
      <div data-builder-double>
        <div className="presentation-editor__hover-tooltip">Double-click to edit header</div>
        <div className="presentation-editor__mode-banner">Editing Header (default) Page 1 – Press Esc to return</div>
        <div className="context-menu">
          <div className="context-menu-item"><span>Insert link</span></div>
          <div className="context-menu-item"><span>Paste</span></div>
        </div>
        <div className="ProseMirror">Paste</div>
      </div>
    )
  },
}))

describe("TemplateWordEditor", () => {
  it("pasa a SuperDoc los mismos «onReady» y «onFieldsChange» en cada dibujado, para que no se reconstruya y pierda lo escrito", () => {
    const view = render(<TemplateWordEditor fields={[]} source={null} disabled={false} onChange={vi.fn()} />)
    view.rerender(<TemplateWordEditor fields={[]} source={null} disabled={false} onChange={vi.fn()} />)
    view.rerender(<TemplateWordEditor fields={[{ id: "sistema:x", label: "X", metadata: { clave: "sistema:x" } }]} source={null} disabled={false} onChange={vi.fn()} />)

    const [first, ...rest] = builder.props
    expect(rest.length).toBeGreaterThanOrEqual(2)
    for (const props of rest) {
      expect(props.onReady).toBe(first!.onReady)
      expect(props.onFieldsChange).toBe(first!.onFieldsChange)
    }
  })

  it("dibuja la cinta de Word en la barra de la plantilla, con «Deshacer» y «Rehacer» del documento a la izquierda, sin resaltado, estilos, regla, copiar formato ni borrar formato", () => {
    builder.props.length = 0
    render(<TemplateWordEditor fields={[]} source={null} disabled={false} onChange={vi.fn()} />)

    const toolbar = builder.props[0]!.toolbar
    expect(toolbar?.selector).toBe("#plantilla-cinta-word")
    expect(toolbar?.groups?.left).toEqual(["undo", "redo"])
    const items = Object.values(toolbar?.groups ?? {}).flat()
    expect(items).toEqual(expect.arrayContaining(["bold", "fontFamily", "table", "lineHeight", "overflow"]))
    for (const removed of ["highlight", "linkedStyles", "ruler", "copyFormat", "clearFormatting"]) expect(items, removed).not.toContain(removed)
  })

  it("solo para leer, no dibuja la cinta ni deja escribir", () => {
    builder.props.length = 0
    render(<TemplateWordEditor fields={[]} source={null} readOnly onChange={vi.fn()} />)

    expect(builder.props[0]!.document?.mode).toBe("viewing")
    expect(builder.props[0]!.toolbar).toBeUndefined()
  })

  it("pone en español los avisos del encabezado y del pie de página", async () => {
    const view = render(<TemplateWordEditor fields={[]} source={null} disabled={false} onChange={vi.fn()} />)
    const tooltip = view.container.querySelector(".presentation-editor__hover-tooltip")!
    const banner = view.container.querySelector(".presentation-editor__mode-banner")!

    expect(tooltip.textContent).toBe("Doble clic para editar el encabezado")
    expect(banner.textContent).toBe("Editando el encabezado · Esc para volver")
    await act(async () => {
      tooltip.textContent = "Double-click to edit footer"
      banner.textContent = "Editing Footer (default) Page 2 – Press Esc to return"
    })
    expect(tooltip.textContent).toBe("Doble clic para editar el pie de página")
    expect(banner.textContent).toBe("Editando el pie de página · Esc para volver")
  })

  it("pone en español el menú del clic derecho y los menús que SuperDoc abre fuera del editor, sin tocar el texto de la hoja", async () => {
    const view = render(<TemplateWordEditor fields={[]} source={null} disabled={false} onChange={vi.fn()} />)

    expect([...view.container.querySelectorAll(".context-menu span")].map((span) => span.textContent)).toEqual(["Insertar vínculo", "Pegar"])
    expect(view.container.querySelector(".ProseMirror")!.textContent).toBe("Paste")
    const popover = document.createElement("div")
    popover.setAttribute("data-sd-part", "dropdown-menu")
    popover.innerHTML = '<div>Add link</div><input placeholder="Type or paste a link"><button> Remove </button><button> Apply </button>'
    await act(async () => {
      document.body.append(popover)
    })
    expect(popover.querySelector("div")!.textContent).toBe("Agregar vínculo")
    expect(popover.querySelector("input")!.getAttribute("placeholder")).toBe("Escriba o pegue un vínculo")
    expect([...popover.querySelectorAll("button")].map((button) => button.textContent)).toEqual([" Quitar ", " Aplicar "])
    popover.remove()
  })

  it("«Logo de la facultad» de la cinta pone la imagen de muestra marcada donde está el cursor, también en el encabezado", async () => {
    builder.props.length = 0
    const setImage = vi.fn(() => true)
    builder.activeEditor = { commands: { setImage } }
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, blob: async () => new Blob(["png"], { type: "image/png" }) })))
    render(<TemplateWordEditor fields={[]} source={null} disabled={false} onChange={vi.fn()} />)
    const toolbar = builder.props[0]!.toolbar!
    const button = toolbar.customButtons!.find((item) => item.name === "facultyLogo")!

    expect(button.tooltip).toBe("Logo de la facultad")
    expect(Object.values(toolbar.groups ?? {}).flat()).toContain("facultyLogo")
    await act(async () => {
      await button.command()
    })

    expect(fetch).toHaveBeenCalledWith("/plantilla/logo-facultad.png")
    expect(setImage).toHaveBeenCalledWith({ src: expect.stringMatching(/^data:image\/png;base64,/), alt: "Logo de la facultad", title: "logo_facultad", size: { width: 160, height: 48 } })
    vi.unstubAllGlobals()
  })

  it("«Salto de página» y «Hoja horizontal» actúan sobre la hoja, no sobre el encabezado, y el botón queda marcado en una hoja horizontal", async () => {
    builder.props.length = 0
    const schema = new Schema({ nodes: { doc: { content: "paragraph+", attrs: { bodySectPr: { default: null } } }, paragraph: { content: "text*", attrs: { paragraphProperties: { default: null }, pageBreakSource: { default: null }, sectionMargins: { default: null } } }, text: {} } })
    const bodySectPr = { name: "w:sectPr", elements: [{ name: "w:pgSz", attributes: { "w:w": "11906", "w:h": "16838" } }] }
    const insertPageBreak = vi.fn(() => true)
    const list = vi.fn(() => ({ items: [] }))
    const button = { activate: vi.fn(), deactivate: vi.fn() }
    const listeners: Record<string, Array<() => void>> = {}
    const emit = (event: string): void => listeners[event]?.forEach((listener) => listener())
    const inHeader = { commands: {} }
    let shown: unknown = null
    const laidOut: Array<() => void> = []
    const scrollToPositionAsync = vi.fn(async () => true)
    const editor = {
      commands: { insertPageBreak, setTextSelection: vi.fn(() => true), splitBlock: vi.fn(() => true) },
      doc: { sections: { list, setHeaderFooterRef: vi.fn() } },
      state: EditorState.create({ doc: schema.node("doc", { bodySectPr }, [schema.node("paragraph", null, [schema.text("Punto 6")])]) }),
      on: (event: string, listener: () => void) => (listeners[event] ??= []).push(listener),
      registerPlugin: vi.fn((plugin: Plugin, order?: (plugin: Plugin, plugins: Plugin[]) => Plugin[]) => {
        if (plugin.props.handleKeyDown) expect(order!(plugin, [plugin, plugin])).toHaveLength(3)
      }),
      dispatch: vi.fn((transaction: Transaction) => {
        editor.state = editor.state.apply(transaction)
        emit("update")
      }),
      presentationEditor: {
        getActiveEditor: () => shown,
        onLayoutUpdated: (listener: () => void) => {
          laidOut.push(listener)
          return () => laidOut.splice(laidOut.indexOf(listener), 1)
        },
        scrollToPositionAsync,
      },
    }
    shown = editor
    builder.superdoc = { activeEditor: editor, toolbar: { getToolbarItemByName: (name: string) => (name === "wideSheet" ? button : undefined) } }
    const onChange = vi.fn()
    render(<TemplateWordEditor fields={[]} source={null} disabled={false} onChange={onChange} />)
    const { toolbar, onReady } = builder.props[0]!
    const buttonOf = (name: string): ToolbarButton => toolbar!.customButtons!.find((item) => item.name === name)!
    onReady!()

    expect([buttonOf("pageBreak").tooltip, buttonOf("wideSheet").tooltip]).toEqual(["Salto de página", "Hoja horizontal"])
    expect(Object.values(toolbar!.groups ?? {}).flat()).toEqual(expect.arrayContaining(["pageBreak", "wideSheet"]))
    expect(editor.registerPlugin).toHaveBeenCalledTimes(2)

    await act(async () => {
      await buttonOf("pageBreak").command()
    })
    expect(scrollToPositionAsync).not.toHaveBeenCalled()
    laidOut.forEach((listener) => listener())
    expect(scrollToPositionAsync).toHaveBeenCalledExactlyOnceWith(editor.state.selection.head, { block: "center" })
    expect(laidOut).toHaveLength(0)

    await act(async () => {
      await buttonOf("wideSheet").command()
    })
    expect(laidOut).toHaveLength(1)
    expect(insertPageBreak).toHaveBeenCalledOnce()
    expect(list).toHaveBeenCalledOnce()
    expect(editor.state.doc.childCount).toBe(2)
    expect(button.activate).toHaveBeenCalled()
    expect(onChange).toHaveBeenCalled()

    await act(async () => {
      await buttonOf("wideSheet").command()
    })
    expect(button.deactivate).toHaveBeenCalled()

    editor.dispatch.mockClear()
    shown = inHeader
    await act(async () => {
      await buttonOf("pageBreak").command()
      await buttonOf("wideSheet").command()
    })
    expect(insertPageBreak).toHaveBeenCalledOnce()
    expect(editor.dispatch).not.toHaveBeenCalled()
    builder.superdoc = null
  })
})
