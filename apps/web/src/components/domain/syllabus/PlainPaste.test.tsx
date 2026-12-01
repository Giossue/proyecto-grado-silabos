import { render } from "@testing-library/react"
import { createRef } from "react"
import { describe, expect, it, vi } from "vitest"
import { FreeTextEditor, type FreeTextEditorHandle } from "@/components/domain/syllabus/FreeTextEditor"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"
import { flush } from "@/test/render"

const blank: DocumentNode = { type: "doc", content: [{ type: "paragraph" }] }
const WORD_HTML =
  '<html xmlns:o="urn:schemas-microsoft-com:office:office"><body><!--StartFragment--><p class=MsoNormal><b><span style="font-family:Calibri;color:#1F3864">Unidad 1</span></b><span style="color:windowtext"> álgebra</span></p><p class=MsoNormal><span style="color:black">Segunda línea</span></p><!--EndFragment--></body></html>'

const paste = (target: HTMLElement, html: string, text: string): void => {
  const event = new Event("paste", { bubbles: true, cancelable: true })
  Object.defineProperty(event, "clipboardData", {
    value: { types: ["text/html", "text/plain"], getData: (type: string) => (type === "text/html" ? html : type === "text/plain" ? text : "") },
  })
  target.dispatchEvent(event)
}

const mount = async (plainPaste: boolean) => {
  const handle = createRef<FreeTextEditorHandle>()
  const onValueChange = vi.fn()
  render(<FreeTextEditor ref={handle} id="libre" label="Contenido" value={blank} plainPaste={plainPaste} onValueChange={onValueChange} />)
  await flush()
  const editor = handle.current!.editor!
  paste(editor.view.dom, WORD_HTML, "Unidad 1 álgebra\nSegunda línea")
  await flush()
  return editor.getJSON() as DocumentNode
}

const marksIn = (node: DocumentNode): string[] => [...(node.marks ?? []).map((mark) => mark.type), ...(node.content ?? []).flatMap(marksIn)]

describe("Pegar en el sílabo", () => {
  it("pega solo el texto, sin colores ni formato de Word, y conserva los saltos de línea", async () => {
    const document = await mount(true)

    expect(marksIn(document)).toEqual([])
    expect((document.content ?? []).map((paragraph) => (paragraph.content ?? []).map((child) => child.text).join(""))).toEqual(["Unidad 1 álgebra", "Segunda línea"])
  })

  it("el editor de la plantilla sigue pegando con formato", async () => {
    const document = await mount(false)

    expect(marksIn(document)).toContain("bold")
  })
})
