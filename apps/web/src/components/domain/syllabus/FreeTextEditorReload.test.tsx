import { createRef } from "react"
import { render } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { FreeTextEditor, type FreeTextEditorHandle } from "@/components/domain/syllabus/FreeTextEditor"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { flush } from "@/test/render"

const doc = (text: string): DocumentNode => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] })

describe("los encabezados de las tablas en el editor", () => {
  it("no dejan escribir ni borrar, y las celdas sí", async () => {
    const paragraph = (text: string): DocumentNode => ({ type: "paragraph", content: [{ type: "text", text }] })
    const grid: DocumentNode = { type: "doc", content: [{ type: "table", content: [
      { type: "tableRow", content: [{ type: "tableHeader", content: [paragraph("Encabezado")] }] },
      { type: "tableRow", content: [{ type: "tableCell", content: [paragraph("Celda")] }] },
    ] }] }
    const ref = createRef<FreeTextEditorHandle>()
    render(<FreeTextEditor id="t" label="Tabla" value={grid} spaces allowTables={false} ref={ref} />)
    await vi.waitFor(() => expect(ref.current?.editor).toBeTruthy())
    const editor = ref.current!.editor!
    const positionOf = (text: string): number => {
      let found = -1
      editor.state.doc.descendants((node, position) => {
        if (node.isText && node.text === text) found = position
      })
      return found
    }
    editor.commands.insertContentAt(positionOf("Encabezado"), "X")
    editor.commands.deleteRange({ from: positionOf("Encabezado"), to: positionOf("Encabezado") + 3 })
    expect(editor.getText()).toContain("Encabezado")
    expect(editor.getText()).not.toContain("XEncabezado")
    editor.commands.insertContentAt(positionOf("Celda"), "Y")
    expect(editor.getText()).toContain("YCelda")
  })
})

describe("recargar el borrador", () => {
  it("al volver a habilitar el editor no reenvía el texto viejo por encima del nuevo", async () => {
    const onValueChange = vi.fn()
    const ref = createRef<FreeTextEditorHandle>()
    const editor = (value: DocumentNode, disabled: boolean) => <FreeTextEditor id="t" label="Texto" value={value} disabled={disabled} onValueChange={onValueChange} ref={ref} />
    const view = render(editor(doc("Texto viejo de esta pestaña"), true))
    await vi.waitFor(() => expect(ref.current?.editor).toBeTruthy())
    await flush()
    view.rerender(editor(doc("Texto nuevo guardado en el servidor"), false))
    await flush()
    expect(onValueChange).not.toHaveBeenCalled()
    expect(ref.current!.editor!.getText()).toContain("Texto nuevo guardado en el servidor")
    expect(ref.current!.editor!.isEditable).toBe(true)
  })
})
