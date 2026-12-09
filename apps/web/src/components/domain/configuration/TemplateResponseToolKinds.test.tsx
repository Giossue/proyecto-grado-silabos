import { fireEvent, render } from "@testing-library/react"
import { createRef } from "react"
import { describe, expect, it, vi } from "vitest"
import { TemplateResponseTool } from "@/components/domain/configuration/TemplateResponseTool"
import { FreeTextEditor, type FreeTextEditorHandle } from "@/components/domain/syllabus/FreeTextEditor"
import { nodesOfType, type DocumentNode } from "@silabos/shared/lib/templateDocument"
import { flush } from "@/test/render"

const line: DocumentNode = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Inicio: " }] }] }
const editorFor = async (content: DocumentNode) => {
  const handle = createRef<FreeTextEditorHandle>()
  const onValueChange = vi.fn()
  render(<FreeTextEditor ref={handle} id="campo" label="Campo" value={content} toolbar={false} onValueChange={onValueChange} />)
  await flush()
  const editor = handle.current!.editor!
  editor.commands.setTextSelection(editor.state.doc.content.size - 1)

  return { editor, saved: () => JSON.parse(JSON.stringify(nodesOfType(onValueChange.mock.calls.at(-1)![0] as DocumentNode, "response")[0]!.attrs)) }
}
const open = async (): Promise<void> => {
  fireEvent.click(document.querySelector('button[aria-label="Tipo de respuesta"]')!)
  await flush()
}
const kinds = (): string[] => [...document.querySelectorAll<HTMLElement>('[role="radiogroup"][aria-label="Tipo de respuesta"] [role="radio"]')].map((item) => item.textContent!.trim())
const pick = async (label: string): Promise<void> => {
  fireEvent.click([...document.querySelectorAll<HTMLElement>('[role="radio"]')].find((item) => item.textContent?.trim() === label)!)
  await flush()
}
const change = async (selector: string, value: string): Promise<void> => {
  fireEvent.change(document.querySelector<HTMLInputElement | HTMLSelectElement>(selector)!, { target: { value } })
  await flush()
}
const insert = async (): Promise<void> => {
  fireEvent.click(document.querySelector<HTMLButtonElement>("[data-response-insert]")!)
  await flush()
}

describe("Escala lineal, Fecha y Hora en la plantilla", () => {
  it("se ofrecen en la lista de tipos, después de los de siempre", async () => {
    const { editor } = await editorFor(line)
    render(<TemplateResponseTool editor={editor} />)
    await open()

    expect(kinds()).toEqual(["Texto", "Respuesta corta", "Elegir una", "Elegir varias", "Escala lineal", "Fecha", "Hora", "Número"])
  })

  it("la escala pide desde, hasta y una etiqueta opcional para cada extremo", async () => {
    const { editor, saved } = await editorFor(line)
    render(<TemplateResponseTool editor={editor} />)
    await open()
    await pick("Escala lineal")

    const from = document.querySelector<HTMLSelectElement>("[data-response-scale-min]")!
    const to = document.querySelector<HTMLSelectElement>("[data-response-scale-max]")!
    expect([from.value, [...from.options].map((option) => option.value)]).toEqual(["1", ["0", "1"]])
    expect([to.value, [...to.options].map((option) => option.value)]).toEqual(["5", ["2", "3", "4", "5", "6", "7", "8", "9", "10"]])
    expect(document.querySelector(`label[for="${from.id}"]`)!.textContent).toBe("Desde")
    expect(document.querySelector(`label[for="${to.id}"]`)!.textContent).toBe("Hasta")
    expect(document.querySelector("[data-response-format]")).toBeNull()
    expect(document.querySelector('input[aria-label="Opción 1"]')).toBeNull()

    await change("[data-response-scale-min]", "0")
    await change("[data-response-scale-max]", "10")
    const minLabel = document.querySelector<HTMLInputElement>("[data-response-min-label]")!
    expect(document.querySelector(`label[for="${minLabel.id}"]`)!.textContent).toBe("Etiqueta del 0")
    await change("[data-response-min-label]", "Nada")
    await change("[data-response-max-label]", "Mucho")
    await insert()

    expect(saved()).toEqual({ kind: "escala", options: [], value: null, scaleMin: 0, scaleMax: 10, minLabel: "Nada", maxLabel: "Mucho" })
  })

  it("una escala de 1 a 5 sin etiquetas no guarda ajustes", async () => {
    const { editor, saved } = await editorFor(line)
    render(<TemplateResponseTool editor={editor} />)
    await open()
    await pick("Escala lineal")
    await insert()

    expect(saved()).toEqual({ kind: "escala", options: [], value: null })
  })

  it.each([
    ["Fecha", "fecha"],
    ["Hora", "hora"],
  ])("«%s» se inserta sin opciones ni formato", async (label, kind) => {
    const { editor, saved } = await editorFor(line)
    render(<TemplateResponseTool editor={editor} />)
    await open()
    await pick(label)

    expect(document.querySelector("[data-response-scale-min]")).toBeNull()
    expect(document.querySelector("[data-response-format]")).toBeNull()
    await insert()
    expect(saved()).toEqual({ kind, options: [], value: "" })
  })

  it("el engranaje de un campo (sin «Insertar») sigue ofreciendo solo Texto y Elegir varias", async () => {
    const { editor } = await editorFor(line)
    render(<TemplateResponseTool editor={editor} advanced={false} />)
    await open()

    expect(kinds()).toEqual(["Texto", "Elegir varias"])
  })
})

describe("Respuesta corta y Número en la plantilla", () => {
  it("«Respuesta corta» se inserta como texto de una sola línea, sin «Con formato»", async () => {
    const { editor, saved } = await editorFor(line)
    render(<TemplateResponseTool editor={editor} />)
    await open()
    await pick("Respuesta corta")

    expect(document.querySelector("[data-response-format]")).toBeNull()
    await insert()
    expect(saved()).toEqual({ kind: "texto", options: [], value: "", singleLine: true })
  })

  it("«Texto» sigue insertándose con «Con formato» y sin «una sola línea»", async () => {
    const { editor, saved } = await editorFor(line)
    render(<TemplateResponseTool editor={editor} />)
    await open()
    await pick("Texto")

    expect(document.querySelector("[data-response-format]")).not.toBeNull()
    await insert()
    expect(saved()).toEqual({ kind: "texto", options: [], value: "", format: false })
  })

  it("«Número» pide el formato, Número u Horas, y guarda solo Horas", async () => {
    const { editor, saved } = await editorFor(line)
    render(<TemplateResponseTool editor={editor} />)
    await open()
    await pick("Número")

    const format = document.querySelector<HTMLSelectElement>("[data-response-number-format]")!
    expect(document.querySelector(`label[for="${format.id}"]`)!.textContent).toBe("Formato")
    expect([format.value, [...format.options].map((option) => option.textContent)]).toEqual(["numero", ["Número", "Horas"]])
    await change("[data-response-number-format]", "horas")
    await insert()
    expect(saved()).toEqual({ kind: "numero", options: [], value: null, numberFormat: "horas" })
  })
})
