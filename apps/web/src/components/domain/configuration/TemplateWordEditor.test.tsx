import { render } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import TemplateWordEditor from "@/components/domain/configuration/TemplateWordEditor"

const builder = vi.hoisted(() => ({ props: [] as Array<{ onReady?: () => void; onFieldsChange?: (fields: unknown[]) => void; toolbar?: { selector?: string; groups?: Record<string, string[]> } }> }))

vi.mock("superdoc/style.layered.css", () => ({}))
vi.mock("@superdoc-dev/template-builder", () => ({
  default: function TemplateBuilderDouble(props: { onReady?: () => void; onFieldsChange?: (fields: unknown[]) => void; toolbar?: { selector?: string; groups?: Record<string, string[]> } }) {
    builder.props.push(props)
    return <div data-builder-double />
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

  it("dibuja la cinta de Word en la barra de la plantilla, sin resaltado, estilos, regla, copiar formato ni borrar formato", () => {
    builder.props.length = 0
    render(<TemplateWordEditor fields={[]} source={null} disabled={false} onChange={vi.fn()} />)

    const toolbar = builder.props[0]!.toolbar
    expect(toolbar?.selector).toBe("#plantilla-cinta-word")
    const items = Object.values(toolbar?.groups ?? {}).flat()
    expect(items).toEqual(expect.arrayContaining(["bold", "fontFamily", "table", "lineHeight", "overflow"]))
    for (const removed of ["highlight", "linkedStyles", "ruler", "copyFormat", "clearFormatting"]) expect(items, removed).not.toContain(removed)
  })
})
