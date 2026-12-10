import { act, render } from "@testing-library/react"
import { useImperativeHandle, type Ref } from "react"
import { describe, expect, it, vi } from "vitest"
import TemplateWordEditor from "@/components/domain/configuration/TemplateWordEditor"

type ToolbarButton = { name: string; tooltip?: string; label?: string; command: () => Promise<void> | void }
type BuilderProps = { document?: { mode?: string }; onReady?: () => void; onFieldsChange?: (fields: unknown[]) => void; toolbar?: { selector?: string; groups?: Record<string, string[]>; customButtons?: ToolbarButton[] }; ref?: Ref<unknown> }

const builder = vi.hoisted(() => ({ props: [] as BuilderProps[], activeEditor: { commands: { setImage: (() => true) as (attrs: Record<string, unknown>) => boolean } } }))

vi.mock("superdoc/style.layered.css", () => ({}))
vi.mock("@superdoc-dev/template-builder", () => ({
  default: function TemplateBuilderDouble(props: BuilderProps) {
    builder.props.push(props)
    useImperativeHandle(props.ref, () => ({ getSuperDoc: () => ({ activeEditor: { presentationEditor: { getActiveEditor: () => builder.activeEditor } } }) }))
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
})
