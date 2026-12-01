import { render } from "@testing-library/react"
import { createRef } from "react"
import { describe, expect, it } from "vitest"
import { FreeTextEditor, type FreeTextEditorHandle } from "@/components/domain/syllabus/FreeTextEditor"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { flush } from "@/test/render"

const cell = (text: string): DocumentNode => ({ type: "tableCell", content: [{ type: "paragraph", ...(text ? { content: [{ type: "text", text }] } : {}) }] })
const table: DocumentNode = {
  type: "doc",
  content: [{ type: "table", content: [{ type: "tableRow", content: [cell(""), cell(""), cell("Tercera")] }] }],
}

const mount = async () => {
  const handle = createRef<FreeTextEditorHandle>()
  render(<FreeTextEditor ref={handle} id="tabla" label="Tabla" value={table} />)
  await flush()
  return handle.current!.editor!
}

const press = (target: Element): boolean => {
  const event = new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 })
  target.dispatchEvent(event)
  return event.defaultPrevented
}

const cellOfSelection = (editor: Awaited<ReturnType<typeof mount>>): number => {
  const { $from } = editor.state.selection
  for (let depth = $from.depth; depth > 0; depth -= 1) if ($from.node(depth).type.name === "tableCell") return $from.index(depth - 1)
  return -1
}

describe("clic en una celda de una tabla del editor", () => {
  it("como en Word, un clic en el espacio vacío de la celda deja el cursor en esa celda y no en la vecina", async () => {
    const editor = await mount()
    const cells = editor.view.dom.querySelectorAll("td")

    expect(press(cells[0]!)).toBe(true)
    expect(cellOfSelection(editor)).toBe(0)
    expect(press(cells[1]!)).toBe(true)
    expect(cellOfSelection(editor)).toBe(1)
  })

  it("en una celda con texto deja el cursor al final de ese texto", async () => {
    const editor = await mount()

    expect(press(editor.view.dom.querySelectorAll("td")[2]!)).toBe(true)
    expect(cellOfSelection(editor)).toBe(2)
    expect(editor.state.selection.$from.parentOffset).toBe("Tercera".length)
  })
})
