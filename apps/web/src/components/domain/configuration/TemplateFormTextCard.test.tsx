import { act, fireEvent, render, waitFor } from "@testing-library/react"
import type { Editor } from "@tiptap/core"
import { useEffect, useEffectEvent, useState } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import * as templateApi from "@/api/template"
import type { TemplateDraftPayload, TemplatePayload } from "@/api/template"
import { NO_TABLES, draftPayload } from "@/components/domain/configuration/templateDraftState"
import { cardOf } from "@/components/domain/configuration/templateFormModel"
import { changedFields, officialTemplate } from "@/components/domain/configuration/templateFormTesting"
import { TemplateFormTextCard } from "@/components/domain/configuration/TemplateFormTextCard"
import { useTemplateDraft } from "@/components/domain/configuration/useTemplateDraft"
import { setTemplateRuntime, templateRuntime } from "@/lib/blocks/runtime"
import { layoutOf, styleDraftOf } from "@/lib/documentLayout"
import { createWrapper, flush } from "@/test/render"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import { nodesOfType, type DocumentNode, type TemplateVariable } from "@silabos/shared/lib/templateDocument"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template")

type Template = NonNullable<TemplatePayload["template"]>

const VARIABLES: TemplateVariable[] = [
  { key: "firma_bibliotecario", label: "Firma de biblioteca", sample: "" },
  { key: "nombre_asignatura", label: "Nombre de la asignatura", sample: "Calidad" },
]
const VERIFICATION = "f-verificacion_bibliografia"
const VERIFICATION_KEY = "verificacion_bibliografia"

function TextCards({ template }: { template: Template }) {
  const draft = useTemplateDraft({ template })
  const [focusId, setFocusId] = useState<string | null>(null)
  const begin = useEffectEvent((): void => draft.start())
  useEffect(() => begin(), [])
  const addText = (): void => setFocusId(draft.addField("s-bibliografia", 0, { quien_llena: "institucional" }))
  const fields = draft.shownSections.flatMap((section) => section.fields).filter((field) => cardOf(field).kind === "texto-fijo")

  return (
    <>
      <output data-payload>{draft.editing ? JSON.stringify(draft.payload()) : ""}</output>
      <output data-status>{draft.status}</output>
      <button type="button" disabled={!draft.canUndo} onClick={draft.undo}>Deshacer</button>
      <button type="button" disabled={!draft.canRedo} onClick={draft.redo}>Rehacer</button>
      <button type="button" onClick={addText}>Agregar texto fijo</button>
      {fields.map((field) => (
        <div key={field.id} data-field-card={field.id}>
          <TemplateFormTextCard draft={draft} field={field} editable={draft.editable} variables={VARIABLES} autoFocus={focusId === field.id} />
        </div>
      ))}
    </>
  )
}

const untouched = (template: Template): string =>
  JSON.stringify(draftPayload({ sections: template.sections, title: template.titleBlock.text, layout: layoutOf(template.layout), style: styleDraftOf(templateRuntime().definition?.document), tables: NO_TABLES, variables: null, presets: null }, template.titleBlock.text))
const root = (): HTMLElement => document.body
const sent = (): string => root().querySelector("[data-payload]")!.textContent!
const payload = (): TemplateDraftPayload => JSON.parse(sent()) as TemplateDraftPayload
const fieldContent = (key: string): DocumentNode => payload().sections.flatMap((section) => section.fields).find((field) => field.key === key)!.content
const status = (): string => root().querySelector("[data-status]")!.textContent!
const cardOfId = (id: string): HTMLElement => root().querySelector<HTMLElement>(`[data-field-card="${id}"]`)!
const textbox = (id: string): HTMLElement => {
  const element = cardOfId(id)?.querySelector<HTMLElement>('[role="textbox"]')
  expect(element, `editor de ${id}`).toBeTruthy()
  return element!
}
const editorOf = (id: string): Editor => (textbox(id) as HTMLElement & { editor: Editor }).editor
const toolbarOf = (id: string): HTMLElement => cardOfId(id).querySelector<HTMLElement>('[role="toolbar"]')!
const button = (scope: ParentNode, name: string): HTMLButtonElement | undefined =>
  [...scope.querySelectorAll<HTMLButtonElement>("button")].find((item) => item.getAttribute("aria-label") === name || item.textContent?.trim() === name)
const harness = (name: string): HTMLButtonElement => [...root().querySelectorAll<HTMLButtonElement>("body > div > button")].find((item) => item.textContent === name)!
const menuItems = (): HTMLElement[] => [...root().querySelectorAll<HTMLElement>('[role="menuitem"]')]
const chips = (id: string): string[] => [...textbox(id).querySelectorAll(".document-variable")].map((chip) => chip.textContent ?? "")
const textOf = (node: DocumentNode): string => (node.type === "text" ? (node.text ?? "") : (node.content ?? []).map(textOf).join(""))

const click = async (element: Element | null | undefined): Promise<void> => {
  expect(element).toBeTruthy()
  fireEvent.click(element!)
  await flush()
}
const openMenu = async (trigger: Element | null | undefined): Promise<void> => {
  expect(trigger).toBeTruthy()
  fireEvent.keyDown(trigger!, { key: "Enter" })
  await flush()
}
const type = async (editor: Editor, text: string): Promise<void> => {
  for (const character of text) {
    act(() => {
      editor.commands.insertContent(character)
    })
  }
  await flush()
}
const undoKey = async (target: Element, init: KeyboardEventInit): Promise<void> => {
  fireEvent.keyDown(target, init)
  await flush()
}
const paste = (target: HTMLElement, html: string, text: string): void => {
  const event = new Event("paste", { bubbles: true, cancelable: true })
  Object.defineProperty(event, "clipboardData", {
    value: { types: ["text/html", "text/plain"], getData: (kind: string) => (kind === "text/html" ? html : kind === "text/plain" ? text : "") },
  })
  target.dispatchEvent(event)
}

const mount = async (change?: (template: Template) => void): Promise<Template> => {
  const template = officialTemplate()
  change?.(template)
  render(<TextCards template={template} />, { wrapper: createWrapper() })
  await flush()
  return template
}

describe("TemplateFormTextCard", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
    Object.defineProperty(Range.prototype, "getClientRects", { value: () => Object.assign([], { item: () => null }), configurable: true })
    Object.defineProperty(Range.prototype, "getBoundingClientRect", { value: () => new DOMRect(0, 0, 0, 0), configurable: true })
  })
  afterEach(() => {
    vi.useRealTimers()
    Reflect.deleteProperty(Range.prototype, "getClientRects")
    Reflect.deleteProperty(Range.prototype, "getBoundingClientRect")
  })

  it("muestra el texto fijo en un editor con el formato de la hoja y el dato del sistema por su nombre, nunca por su código", async () => {
    await mount()

    expect(textbox(VERIFICATION).getAttribute("contenteditable")).toBe("true")
    expect(chips(VERIFICATION)).toEqual(["Firma de biblioteca"])
    expect(textbox(VERIFICATION).textContent).not.toContain("firma_bibliotecario")
    const toolbar = toolbarOf(VERIFICATION)
    for (const label of ["Negrita", "Cursiva", "Subrayado", "Color del texto", "Alinear a la izquierda", "Centrar", "Alinear a la derecha", "Justificar", "Lista con viñetas", "Lista numerada"]) {
      expect(button(toolbar, label), label).toBeTruthy()
    }
    expect(button(toolbar, "Dato del sistema")!.textContent!.trim()).toBe("Dato del sistema")
    expect(cardOfId(VERIFICATION).textContent).toContain("Se imprime igual en todos los sílabos. El docente no lo cambia.")
  })

  it("abrir el editor, mover el cursor y abrir el menú sin escribir no cambia nada: la plantilla se envía byte a byte", async () => {
    const template = await mount()
    const editor = editorOf(VERIFICATION)

    fireEvent.pointerDown(textbox(VERIFICATION))
    fireEvent.mouseDown(textbox(VERIFICATION))
    act(() => {
      editor.commands.focus("end")
      editor.commands.setTextSelection(1)
    })
    await openMenu(button(toolbarOf(VERIFICATION), "Dato del sistema"))
    fireEvent.keyDown(root().querySelector('[role="menu"]')!, { key: "Escape" })
    await flush()
    act(() => {
      editor.commands.blur()
    })
    await flush()

    expect(sent()).toBe(untouched(template))
    expect(status()).toBe("saved")
    expect(harness("Deshacer").disabled).toBe(true)
    await waitFor(() => expect(templateApi.checkTemplateDraft).toHaveBeenCalled(), { timeout: 3000 })
    expect(JSON.stringify(vi.mocked(templateApi.checkTemplateDraft).mock.calls.at(-1)![1])).toBe(untouched(template))
  })

  it("un texto fijo que termina en una lista tampoco cambia al entrar en él", async () => {
    const template = await mount((official) => {
      const field = official.sections.flatMap((section) => section.fields).find((item) => item.id === VERIFICATION)!
      field.content = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Revisado por:" }] }, { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Biblioteca" }] }] }] }] }
    })
    const editor = editorOf(VERIFICATION)

    act(() => {
      editor.commands.focus("end")
      editor.commands.setTextSelection(3)
    })
    await flush()

    expect(textbox(VERIFICATION).querySelector("ul")!.textContent).toBe("Biblioteca")
    expect(sent()).toBe(untouched(template))
    expect(status()).toBe("saved")
  })

  it("lo que se escribe de seguido es un solo paso de deshacer, cambia solo ese campo y «Deshacer» y «Rehacer» devuelven el texto al editor", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    const template = await mount()
    const editor = editorOf(VERIFICATION)
    act(() => {
      editor.commands.focus("end")
    })

    await type(editor, "Ho")
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    await type(editor, "la")

    expect(changedFields(JSON.parse(untouched(template)) as TemplateDraftPayload, payload())).toEqual([VERIFICATION_KEY])
    expect(textOf(fieldContent(VERIFICATION_KEY))).toBe("Hola")
    expect(textbox(VERIFICATION).textContent).toBe("Firma de bibliotecaHola")
    expect(status()).toBe("unsaved")

    await click(harness("Deshacer"))
    expect(textOf(fieldContent(VERIFICATION_KEY))).toBe("Ho")
    expect(textbox(VERIFICATION).textContent).toBe("Firma de bibliotecaHo")

    await click(harness("Deshacer"))
    expect(sent()).toBe(untouched(template))
    expect(textbox(VERIFICATION).textContent).toBe("Firma de biblioteca")
    expect(harness("Deshacer").disabled).toBe(true)
    expect(status()).toBe("saved")

    await click(harness("Rehacer"))
    await click(harness("Rehacer"))
    expect(textOf(fieldContent(VERIFICATION_KEY))).toBe("Hola")
    expect(textbox(VERIFICATION).textContent).toBe("Firma de bibliotecaHola")
  })

  it("«Dato del sistema» lista los datos por su nombre, inserta el elegido donde está el cursor y se deshace de una vez", async () => {
    const template = await mount()
    const editor = editorOf(VERIFICATION)
    act(() => {
      editor.commands.focus("start")
    })

    await openMenu(button(toolbarOf(VERIFICATION), "Dato del sistema"))
    expect(menuItems().map((item) => item.textContent?.trim())).toEqual(["Firma de biblioteca", "Nombre de la asignatura"])
    await click(menuItems().find((item) => item.textContent?.trim() === "Nombre de la asignatura"))

    const content = fieldContent(VERIFICATION_KEY)
    expect(nodesOfType(content, "variable").map((node) => node.attrs?.id)).toEqual(["nombre_asignatura", "firma_bibliotecario"])
    expect(nodesOfType(content, "variable")[0]!.attrs?.label).toBe("Nombre de la asignatura")
    expect(nodesOfType(content, "response")).toEqual([])
    expect(chips(VERIFICATION)).toEqual(["Nombre de la asignatura", "Firma de biblioteca"])
    expect(changedFields(JSON.parse(untouched(template)) as TemplateDraftPayload, payload())).toEqual([VERIFICATION_KEY])

    await click(harness("Deshacer"))
    expect(sent()).toBe(untouched(template))
    expect(chips(VERIFICATION)).toEqual(["Firma de biblioteca"])
    expect(harness("Deshacer").disabled).toBe(true)
  })

  it("Ctrl+Z y Ctrl+Y dentro del texto usan el mismo deshacer del constructor y dejan la plantilla byte a byte", async () => {
    const template = await mount()
    const editor = editorOf(VERIFICATION)
    act(() => {
      editor.commands.focus("end")
    })
    await type(editor, "Hola")

    await undoKey(textbox(VERIFICATION), { key: "z", ctrlKey: true })
    expect(sent()).toBe(untouched(template))
    expect(textbox(VERIFICATION).textContent).toBe("Firma de biblioteca")
    expect(harness("Rehacer").disabled).toBe(false)

    await undoKey(textbox(VERIFICATION), { key: "y", ctrlKey: true })
    expect(textOf(fieldContent(VERIFICATION_KEY))).toBe("Hola")
    expect(textbox(VERIFICATION).textContent).toBe("Firma de bibliotecaHola")

    await undoKey(textbox(VERIFICATION), { key: "z", ctrlKey: true })
    await undoKey(textbox(VERIFICATION), { key: "z", ctrlKey: true, shiftKey: true })
    expect(textOf(fieldContent(VERIFICATION_KEY))).toBe("Hola")
  })

  it("da negrita, alineación y listas como la hoja, y la tarjeta sigue siendo de texto fijo", async () => {
    await mount()
    const editor = editorOf(VERIFICATION)
    act(() => {
      editor.commands.focus("end")
    })
    await type(editor, "Hola")
    act(() => {
      editor.commands.setTextSelection({ from: 2, to: 6 })
    })

    await click(button(toolbarOf(VERIFICATION), "Negrita"))
    expect(nodesOfType(fieldContent(VERIFICATION_KEY), "text").map((node) => [node.text, node.marks?.map((mark) => mark.type)])).toEqual([["Hola", ["bold"]]])
    expect(button(toolbarOf(VERIFICATION), "Negrita")!.getAttribute("aria-pressed")).toBe("true")

    await click(button(toolbarOf(VERIFICATION), "Centrar"))
    expect(fieldContent(VERIFICATION_KEY).content![0]!.attrs?.textAlign).toBe("center")

    await click(button(toolbarOf(VERIFICATION), "Lista con viñetas"))
    const content = fieldContent(VERIFICATION_KEY)
    expect(content.content!.map((node) => node.type)).toEqual(["bulletList"])
    expect(cardOf({ id: VERIFICATION, key: VERIFICATION_KEY, label: "", quien_llena: "institucional", content }).kind).toBe("texto-fijo")
    expect(textbox(VERIFICATION).querySelector("ul strong")!.textContent).toBe("Hola")
  })

  it("pegar trae solo el texto: no crea tablas ni espacios para el docente", async () => {
    await mount()
    const editor = editorOf(VERIFICATION)
    act(() => {
      editor.commands.focus("end")
    })

    paste(textbox(VERIFICATION), '<table><tr><td>Celda</td></tr></table><p>Fin <span data-response="{&quot;kind&quot;:&quot;texto&quot;}"></span></p>', "Celda\nFin")
    await flush()

    const content = fieldContent(VERIFICATION_KEY)
    expect(nodesOfType(content, "table")).toEqual([])
    expect(nodesOfType(content, "response")).toEqual([])
    expect(textOf(content)).toBe("CeldaFin")
    expect(cardOf({ id: VERIFICATION, key: VERIFICATION_KEY, label: "", quien_llena: "institucional", content }).kind).toBe("texto-fijo")
  })

  it("«Agregar texto fijo» deja el cursor en el texto nuevo y se deshace de una vez", async () => {
    const template = await mount()

    await click(harness("Agregar texto fijo"))
    const created = [...root().querySelectorAll<HTMLElement>("[data-field-card]")].map((item) => item.getAttribute("data-field-card")!).find((id) => id !== VERIFICATION)!
    expect(created).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(textbox(created)))
    expect(editorOf(created).isFocused).toBe(true)

    await click(harness("Deshacer"))
    expect(sent()).toBe(untouched(template))
    expect(root().querySelector(`[data-field-card="${created}"]`)).toBeNull()
  })
})
