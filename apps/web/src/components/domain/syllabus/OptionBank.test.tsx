import { fireEvent, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { FreeTextEditor } from "@/components/domain/syllabus/FreeTextEditor"
import { OptionBankProvider, OptionFieldProvider } from "@/components/domain/syllabus/OptionBankContext"
import { optionTargetId } from "@silabos/shared/lib/optionBank"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { flush, renderWithProviders as render } from "@/test/render"

const doc = (text: string): DocumentNode => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] })
const contents = optionTargetId("unidades", "units.semanas.contenidos")
const bank = [
  { id: "o1", options: ["Aula invertida"], targets: ["metodologia"] },
  { id: "o2", options: ["Introducción a los datos"], targets: [contents] },
]
const opciones = () => screen.queryByRole("button", { name: "Opciones" })

const withBank = (fieldKey: string, children: ReactNode) => (
  <OptionBankProvider bank={bank}>
    <OptionFieldProvider fieldKey={fieldKey}>{children}</OptionFieldProvider>
  </OptionBankProvider>
)

describe("opciones del banco en el editor de texto del docente", () => {
  beforeEach(() => {
    Object.defineProperty(Range.prototype, "getClientRects", { value: () => Object.assign([], { item: () => null }), configurable: true })
    Object.defineProperty(Range.prototype, "getBoundingClientRect", { value: () => new DOMRect(0, 0, 0, 0), configurable: true })
  })
  afterEach(() => {
    Reflect.deleteProperty(Range.prototype, "getClientRects")
    Reflect.deleteProperty(Range.prototype, "getBoundingClientRect")
  })

  const editorOf = async (name: string): Promise<HTMLElement> => {
    await flush()
    return vi.waitFor(() => screen.getByRole("textbox", { name }))
  }

  it("al enfocar un campo con opciones muestra «Opciones» y pega la elegida", async () => {
    const user = userEvent.setup()
    const onValueChange = vi.fn()
    render(withBank("metodologia", <FreeTextEditor id="m" label="Metodología" value={doc("Enfoque:")} onValueChange={onValueChange} />))
    const editor = await editorOf("Metodología")
    expect(opciones()).toBeNull()
    fireEvent.focus(editor)
    expect(opciones()).not.toBeNull()
    await user.click(opciones()!)
    await user.click(screen.getByRole("button", { name: "Aula invertida" }))
    await flush()
    expect(editor.textContent).toContain("Aula invertida")
    expect(editor.textContent).toContain("Enfoque:")
    expect(JSON.stringify(onValueChange.mock.calls.at(-1)?.[0])).toContain("Aula invertida")
    expect(screen.getByRole("button", { name: "Aula invertida" })).toBeTruthy()
  })

  it("un campo sin opciones no muestra el botón", async () => {
    render(withBank("habilidades_blandas", <FreeTextEditor id="h" label="Habilidades" value={doc("Texto")} />))
    const editor = await editorOf("Habilidades")
    fireEvent.focus(editor)
    expect(opciones()).toBeNull()
  })

  it("bloqueado no muestra el botón", async () => {
    render(withBank("metodologia", <FreeTextEditor id="m" label="Metodología" value={doc("Texto")} disabled />))
    const editor = await editorOf("Metodología")
    fireEvent.focus(editor)
    expect(opciones()).toBeNull()
  })

  it("sin banco (fuera del sílabo del docente) no muestra el botón", async () => {
    render(
      <OptionFieldProvider fieldKey="metodologia">
        <FreeTextEditor id="m" label="Metodología" value={doc("Texto")} />
      </OptionFieldProvider>,
    )
    const editor = await editorOf("Metodología")
    fireEvent.focus(editor)
    expect(opciones()).toBeNull()
  })
})

