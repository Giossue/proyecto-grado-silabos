import { act, render } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { TemplateCodeEditor } from "@/components/domain/configuration/TemplateCodeEditor"

vi.mock("codemirror-json-schema", () => ({
  JSONValidation: class {
    doValidation() {
      return []
    }
  },
  handleRefresh: () => false,
  jsonCompletion: () => () => null,
  jsonPointerForPosition: () => "",
  stateExtensions: () => [],
  updateSchema: () => undefined,
}))

const content = (): HTMLElement => document.body.querySelector<HTMLElement>(".cm-content")!

describe("TemplateCodeEditor", () => {
  it("muestra el JSON con su nombre accesible y sigue el valor que llega", async () => {
    const onChange = vi.fn()
    const view = render(<TemplateCodeEditor value={'{"titulo": "Uno"}'} onChange={onChange} schema={null} label="Código de la sección" describedBy="errores" />)
    expect(content().getAttribute("aria-label")).toBe("Código de la sección")
    expect(content().getAttribute("aria-describedby")).toBe("errores")
    expect(content().getAttribute("contenteditable")).toBe("true")
    expect(content().textContent).toBe('{"titulo": "Uno"}')

    await act(async () => view.rerender(<TemplateCodeEditor value={'{"titulo": "Dos"}'} onChange={onChange} schema={null} label="Código de la sección" />))
    expect(content().textContent).toBe('{"titulo": "Dos"}')
    expect(onChange).toHaveBeenLastCalledWith('{"titulo": "Dos"}')
  })

  it("con el proceso abierto se puede leer pero no escribir", () => {
    render(<TemplateCodeEditor value="{}" onChange={vi.fn()} schema={null} label="JSON de la plantilla" readOnly />)
    expect(content().getAttribute("contenteditable")).toBe("false")
  })
})
