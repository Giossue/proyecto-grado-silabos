import { act, fireEvent, render, waitFor } from "@testing-library/react"
import type { Editor } from "@tiptap/core"
import { createRef, useEffect, useEffectEvent, type RefObject } from "react"
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest"
import * as templateApi from "@/api/template"
import type { TemplateDraftPayload, TemplatePayload } from "@/api/template"
import { body, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { NO_TABLES, draftPayload } from "@/components/domain/configuration/templateDraftState"
import { cardOf } from "@/components/domain/configuration/templateFormModel"
import { changedFields, officialTemplate } from "@/components/domain/configuration/templateFormTesting"
import { TemplateFormMixedCard } from "@/components/domain/configuration/TemplateFormMixedCard"
import { TemplateResponseTool } from "@/components/domain/configuration/TemplateResponseTool"
import { useTemplateDraft, type TemplateDraft } from "@/components/domain/configuration/useTemplateDraft"
import { FreeTextEditor, type FreeTextEditorHandle } from "@/components/domain/syllabus/FreeTextEditor"
import { setTemplateRuntime, templateRuntime } from "@/lib/blocks/runtime"
import { layoutOf, styleDraftOf } from "@/lib/documentLayout"
import { createWrapper } from "@/test/render"
import type { TemplateDefinitionPayload } from "@silabos/shared/lib/blocks/types"
import { nodesOfType, type DocumentNode, type TemplateVariable } from "@silabos/shared/lib/templateDocument"
import definition from "@silabos/shared/test/fixtures/template-definition.json"

vi.mock("@/api/template", async (original) => ({
  ...(await original<typeof templateApi>()),
  importTemplateJson: vi.fn(),
  checkTemplateDraft: vi.fn(),
  previewTemplateDraft: vi.fn(),
  getTemplateDraftImpact: vi.fn(),
  getTemplateAiPermissions: vi.fn(),
}))

type Template = NonNullable<TemplatePayload["template"]>

const VARIABLES: TemplateVariable[] = [
  { key: "firma_bibliotecario", label: "Firma de biblioteca", sample: "" },
  { key: "nombre_asignatura", label: "Nombre de la asignatura", sample: "Calidad" },
]
const PREREQUISITES = "f-correquisitos_asignatura"
const PREREQUISITES_KEY = "correquisitos_asignatura"
const ETHICS = "f-conducta_etica"
const CAMPUS = "f-nombre_campus"
const CAMPUS_KEY = "nombre_campus"
const CARD_KINDS = ["Respuesta corta", "Párrafo", "Varias opciones", "Casillas", "Desplegable", "Número", "Escala lineal", "Fecha", "Hora"]

function MixedCards({ template, draftRef }: { template: Template; draftRef: RefObject<TemplateDraft | null> }) {
  const draft = useTemplateDraft({ template })
  const begin = useEffectEvent((): void => draft.start())
  useEffect(() => begin(), [])
  useEffect(() => {
    draftRef.current = draft
  })
  const fields = draft.shownSections.flatMap((section) => section.fields).filter((field) => cardOf(field).kind === "texto-respuestas")

  return (
    <>
      {fields.map((field) => (
        <div key={field.id} data-field-card={field.id}>
          <TemplateFormMixedCard draft={draft} field={field} editable={draft.editable} variables={VARIABLES} />
        </div>
      ))}
    </>
  )
}

const mountCards = async (template: Template) => {
  const draftRef = createRef<TemplateDraft | null>() as RefObject<TemplateDraft | null>
  const view = render(<MixedCards template={template} draftRef={draftRef} />, { wrapper: createWrapper() })
  await settle()
  return { draft: () => draftRef.current!, payload: () => JSON.stringify(draftRef.current!.payload()), unmount: view.unmount }
}

const withSentence = (template: Template): Template => {
  const field = template.sections.flatMap((section) => section.fields).find((item) => item.id === CAMPUS)!
  const paragraph = field.content.content![0]!
  field.content = { ...field.content, content: [{ ...paragraph, content: [{ type: "text", text: "Sede: " }, ...paragraph.content!] }] }
  return template
}
const untouched = (template: Template): string =>
  JSON.stringify(draftPayload({ sections: template.sections, title: template.titleBlock.text, layout: layoutOf(template.layout), style: styleDraftOf(templateRuntime().definition?.document), tables: NO_TABLES, variables: null, presets: null }, template.titleBlock.text))
const sentBodies = (mock: unknown): string[] => (mock as Mock).mock.calls.map((call) => JSON.stringify(call[1]))
const parsed = (payload: string): TemplateDraftPayload => JSON.parse(payload) as TemplateDraftPayload
const fieldContent = (payload: string, key: string): DocumentNode => parsed(payload).sections.flatMap((section) => section.fields).find((field) => field.key === key)!.content
const textOf = (node: DocumentNode): string => (node.type === "text" ? (node.text ?? "") : (node.content ?? []).map(textOf).join(""))

const cardOfId = (id: string): HTMLElement => body().querySelector<HTMLElement>(`[data-field-card="${id}"]`)!
const textbox = (scope: ParentNode): HTMLElement & { editor: Editor } => {
  const element = scope.querySelector<HTMLElement>('[role="textbox"]')
  expect(element).toBeTruthy()
  return element as HTMLElement & { editor: Editor }
}
const cardEditor = (id: string): Editor => textbox(cardOfId(id)).editor
const toolbarOf = (id: string): HTMLElement => cardOfId(id).querySelector<HTMLElement>('[role="toolbar"]')!
const buttonIn = (scope: ParentNode, name: string): HTMLButtonElement | undefined =>
  [...scope.querySelectorAll<HTMLButtonElement>("button")].find((item) => item.getAttribute("aria-label") === name || item.textContent?.trim() === name)
const popover = (): HTMLElement => body().querySelector<HTMLElement>('[data-slot="popover-content"]')!
const radios = (): HTMLElement[] => [...popover().querySelectorAll<HTMLElement>('[role="radio"]')]
const checkedKind = (): string | undefined => radios().find((item) => item.getAttribute("aria-checked") === "true")?.textContent?.trim()
const answerAt = (editor: Editor): number => {
  let at = -1
  editor.state.doc.descendants((node, position) => {
    if (at < 0 && node.type.name === "response") at = position
  })
  return at
}

const click = async (element: Element | null | undefined): Promise<void> => {
  expect(element).toBeTruthy()
  fireEvent.click(element!)
  await settle()
}
const pick = async (label: string): Promise<void> => click(radios().find((item) => item.textContent?.trim() === label))
const write = async (label: string, text: string): Promise<void> => {
  fireEvent.change(body().querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!, { target: { value: text } })
  await settle()
}
const fill = async (selector: string, text: string): Promise<void> => {
  fireEvent.change(body().querySelector<HTMLInputElement>(selector)!, { target: { value: text } })
  await settle()
}
const press = async (selector: string): Promise<void> => click(body().querySelector(selector))
const run = async (change: () => void): Promise<void> => {
  act(change)
  await settle()
}
const focusAt = async (editor: Editor, position: "start" | "end"): Promise<void> => {
  act(() => {
    editor.commands.focus(position)
  })
  await waitFor(() => expect(editor.view.hasFocus()).toBe(true))
  await settle()
}
const type = async (editor: Editor, text: string): Promise<void> => {
  for (const character of text) {
    act(() => {
      editor.commands.insertContent(character)
    })
  }
  await settle()
}
const writeOptions = async (...titles: string[]): Promise<void> => {
  for (const [index, title] of titles.entries()) {
    if (index > 0) await press("[data-response-add-option]")
    await write(`Opción ${index + 1}`, title)
  }
}
const insertWithSameId = async (): Promise<void> => {
  const random = vi.spyOn(Math, "random").mockReturnValue(0.5)
  await press("[data-response-insert]")
  random.mockRestore()
}
const openCardTool = async (id: string): Promise<void> => click(cardOfId(id).querySelector("[data-response-trigger]"))

const mapNodes = (node: DocumentNode, change: (node: DocumentNode) => DocumentNode[]): DocumentNode =>
  node.content ? { ...node, content: node.content.flatMap((child) => change(mapNodes(child, change))) } : node
const directPayload = async (template: Template, fieldId: string, change: (node: DocumentNode) => DocumentNode[]): Promise<string> => {
  const direct = await mountCards(template)
  const field = direct.draft().sections.flatMap((section) => section.fields).find((item) => item.id === fieldId)!
  await run(() => direct.draft().setFieldContent(fieldId, mapNodes(structuredClone(field.content), change)))
  const payload = direct.payload()
  direct.unmount()
  await settle()
  return payload
}

describe("TemplateFormMixedCard", () => {
  beforeEach(() => {
    vi.resetAllMocks()
    setTemplateRuntime(definition as unknown as TemplateDefinitionPayload, {})
    vi.mocked(templateApi.checkTemplateDraft).mockResolvedValue({ problems: [] })
    vi.mocked(templateApi.previewTemplateDraft).mockResolvedValue({ sheets: [], sections: [] } as unknown as Awaited<ReturnType<typeof templateApi.previewTemplateDraft>>)
    vi.mocked(templateApi.getTemplateDraftImpact).mockResolvedValue({ affected: false, in_progress: 0, keep: 0, lose: 0, back_to_draft: 0, careers: [] })
    vi.mocked(templateApi.importTemplateJson).mockResolvedValue({ message: "ok" })
    vi.mocked(templateApi.getTemplateAiPermissions).mockResolvedValue({ fields: [] })
    Object.defineProperty(Range.prototype, "getClientRects", { value: () => Object.assign([], { item: () => null }), configurable: true })
    Object.defineProperty(Range.prototype, "getBoundingClientRect", { value: () => new DOMRect(0, 0, 0, 0), configurable: true })
  })
  afterEach(() => {
    vi.useRealTimers()
    Reflect.deleteProperty(Range.prototype, "getClientRects")
    Reflect.deleteProperty(Range.prototype, "getBoundingClientRect")
  })

  it("en la plantilla oficial, correquisitos y conducta ética muestran su texto en un editor con formato, respuestas y datos del sistema", async () => {
    await mountCards(officialTemplate())

    expect([...body().querySelectorAll("[data-field-card]")].map((item) => item.getAttribute("data-field-card"))).toEqual([PREREQUISITES, ETHICS])
    expect(textbox(cardOfId(PREREQUISITES)).getAttribute("contenteditable")).toBe("true")
    expect(textbox(cardOfId(PREREQUISITES)).textContent).toBe("Ninguno")
    expect(textbox(cardOfId(ETHICS)).querySelector("ul strong")!.textContent).toBe("Puntualidad:")
    for (const label of ["Negrita", "Cursiva", "Subrayado", "Color del texto", "Centrar", "Lista con viñetas", "Lista numerada", "Insertar respuesta", "Quitar respuesta", "Dato del sistema"]) {
      expect(buttonIn(toolbarOf(PREREQUISITES), label), label).toBeTruthy()
    }
    expect(buttonIn(toolbarOf(PREREQUISITES), "Insertar respuesta")!.textContent!.trim()).toBe("Insertar respuesta")
    expect(buttonIn(toolbarOf(PREREQUISITES), "Quitar respuesta")!.disabled).toBe(true)
    expect(cardOfId(PREREQUISITES).textContent).not.toContain("El docente recibe este texto y lo puede cambiar.")
  })

  it("una respuesta dentro de una frase se ve en su sitio, sin texto de ayuda, y elegirla sin cambiar nada no toca la plantilla", async () => {
    const template = withSentence(officialTemplate())
    const cards = await mountCards(template)

    const shown = textbox(cardOfId(CAMPUS))
    expect(shown.textContent).toMatch(/^Sede: /)
    expect(shown.querySelector(".document-response")!.textContent).toContain("Laguacoto")
    expect(cardOfId(CAMPUS).textContent).not.toContain("Haga clic en una respuesta para cambiarla o quitarla.")

    const editor = cardEditor(CAMPUS)
    await focusAt(editor, "end")
    await run(() => {
      editor.commands.setNodeSelection(answerAt(editor))
    })
    await click(buttonIn(toolbarOf(CAMPUS), "Cambiar respuesta"))
    expect(checkedKind()).toBe("Desplegable")
    fireEvent.keyDown(popover(), { key: "Escape" })
    await settle()

    expect(cards.payload()).toBe(untouched(template))
    expect(cards.draft().canUndo).toBe(false)
    expect(cards.draft().status).toBe("saved")
  })

  it("sin escribir, entrar en los textos, mover el cursor y abrir los menús deja sin cambios las cuatro peticiones de la plantilla oficial", async () => {
    const official = officialTemplate()
    const expected = untouched(official)
    const cards = await mountCards(official)
    for (const id of [PREREQUISITES, ETHICS]) {
      const editor = cardEditor(id)
      fireEvent.pointerDown(textbox(cardOfId(id)))
      fireEvent.mouseDown(textbox(cardOfId(id)))
      await focusAt(editor, "end")
      await run(() => {
        editor.commands.setTextSelection(3)
      })
    }
    await openCardTool(ETHICS)
    expect(radios().map((item) => item.textContent?.trim())).toEqual(CARD_KINDS)
    fireEvent.keyDown(popover(), { key: "Escape" })
    await settle()
    await run(() => {
      cardEditor(ETHICS).commands.blur()
    })

    expect(cards.payload()).toBe(expected)
    expect(cards.draft().status).toBe("saved")
    expect(cards.draft().canUndo).toBe(false)
    await waitFor(() => expect(templateApi.checkTemplateDraft).toHaveBeenCalled(), { timeout: 3000 })
    await act(() => cards.draft().togglePreview())
    await act(() => cards.draft().togglePreview())
    await act(() => cards.draft().save())

    expect(sentBodies(templateApi.checkTemplateDraft).at(-1)).toBe(expected)
    expect(sentBodies(templateApi.previewTemplateDraft)).toEqual([expected])
    expect(sentBodies(templateApi.getTemplateDraftImpact)).toEqual([expected])
    expect(sentBodies(templateApi.importTemplateJson)).toEqual([expected])
  })

  it("escribir en el texto cambia solo ese campo igual que cambiar su contenido en el borrador, en un paso, y deshacer lo deja idéntico", async () => {
    const official = officialTemplate()
    const expected = await directPayload(official, PREREQUISITES, (node) => [node.type === "text" && node.text === "Ninguno" ? { ...node, text: "Ninguno por ahora" } : node])

    const cards = await mountCards(official)
    const editor = cardEditor(PREREQUISITES)
    await focusAt(editor, "end")
    await type(editor, " por ahora")

    expect(cards.payload()).toBe(expected)
    expect(changedFields(parsed(untouched(official)), parsed(cards.payload()))).toEqual([PREREQUISITES_KEY])
    expect(textOf(fieldContent(cards.payload(), PREREQUISITES_KEY))).toBe("Ninguno por ahora")
    expect(cards.draft().status).toBe("unsaved")

    await run(() => cards.draft().undo())
    expect(cards.payload()).toBe(untouched(official))
    expect(textbox(cardOfId(PREREQUISITES)).textContent).toBe("Ninguno")
    expect(cards.draft().canUndo).toBe(false)
  })

  it("«Insertar respuesta» ofrece los tipos de las tarjetas y pone la respuesta en el cursor, en un paso", async () => {
    const official = officialTemplate()
    const cards = await mountCards(official)
    const editor = cardEditor(PREREQUISITES)
    await focusAt(editor, "end")
    await openCardTool(PREREQUISITES)
    expect(radios().map((item) => item.textContent?.trim())).toEqual(CARD_KINDS)
    expect(popover().textContent).not.toContain("Cómo se muestra")
    await pick("Desplegable")
    await writeOptions("Sí", "No")
    await insertWithSameId()

    const shown = cards.payload()
    const content = fieldContent(shown, PREREQUISITES_KEY)
    expect(textOf(content)).toBe("Ninguno")
    const [response] = nodesOfType(content, "response")
    expect(nodesOfType(content, "response").map((node) => [node.attrs?.kind, node.attrs?.display, (node.attrs?.options as Array<{ title: string }>).map((option) => option.title)])).toEqual([["una", "desplegable", ["Sí", "No"]]])
    expect(changedFields(parsed(untouched(official)), parsed(shown))).toEqual([PREREQUISITES_KEY])

    await run(() => cards.draft().undo())
    expect(cards.payload()).toBe(untouched(official))
    cards.unmount()
    await settle()
    expect(shown).toBe(await directPayload(official, PREREQUISITES, (node) => [node.type === "paragraph" && textOf(node) === "Ninguno" ? { ...node, content: [...(node.content ?? []), response!] } : node]))
  })

  it("la respuesta elegida se cambia en su sitio con «Cambiar respuesta», sin tocar el resto del texto", async () => {
    const template = withSentence(officialTemplate())
    const renamed = (node: DocumentNode): DocumentNode[] => {
      if (node.type !== "response") return [node]
      const options = (node.attrs?.options as Array<{ title: string }>).map((option, index) => (index === 0 ? { ...option, title: "Matriz central" } : option))
      return [{ ...node, attrs: { ...node.attrs, options } }]
    }
    const expected = await directPayload(template, CAMPUS, renamed)

    const cards = await mountCards(template)
    const editor = cardEditor(CAMPUS)
    await run(() => {
      editor.commands.setNodeSelection(answerAt(editor))
    })
    expect(buttonIn(toolbarOf(CAMPUS), "Insertar respuesta")).toBeUndefined()
    expect(buttonIn(toolbarOf(CAMPUS), "Quitar respuesta")!.disabled).toBe(false)
    await click(buttonIn(toolbarOf(CAMPUS), "Cambiar respuesta"))
    expect(checkedKind()).toBe("Desplegable")
    expect(body().querySelector("[data-response-insert]")!.textContent).toBe("Guardar cambios")
    await write("Opción 1", "Matriz central")
    await press("[data-response-insert]")

    expect(cards.payload()).toBe(expected)
    expect(changedFields(parsed(untouched(template)), parsed(cards.payload()))).toEqual([CAMPUS_KEY])
    expect(textbox(cardOfId(CAMPUS)).querySelector(".document-response")!.textContent).toContain("Matriz central")

    await run(() => cards.draft().undo())
    expect(cards.payload()).toBe(untouched(template))
  })

  it("«Quitar respuesta» borra solo la respuesta elegida y el texto de alrededor queda", async () => {
    const template = withSentence(officialTemplate())
    const expected = await directPayload(template, CAMPUS, (node) => (node.type === "response" ? [] : [node]))
    expect(nodesOfType(fieldContent(expected, CAMPUS_KEY), "response")).toEqual([])

    const cards = await mountCards(template)
    const editor = cardEditor(CAMPUS)
    await run(() => {
      editor.commands.setNodeSelection(answerAt(editor))
    })
    await click(buttonIn(toolbarOf(CAMPUS), "Quitar respuesta"))

    expect(cards.payload()).toBe(expected)
    expect(textOf(fieldContent(cards.payload(), CAMPUS_KEY))).toBe("Sede: ")
    expect(changedFields(parsed(untouched(template)), parsed(cards.payload()))).toEqual([CAMPUS_KEY])

    await run(() => cards.draft().undo())
    expect(cards.payload()).toBe(untouched(template))
    expect(textbox(cardOfId(CAMPUS)).querySelector(".document-response")).not.toBeNull()
  })

  it("«Insertar» no se desactiva con un ajuste mal puesto: lo marca y no inserta nada", async () => {
    const official = officialTemplate()
    const cards = await mountCards(official)
    await focusAt(cardEditor(PREREQUISITES), "end")
    await openCardTool(PREREQUISITES)
    await pick("Casillas")
    await writeOptions("Aula", "Laboratorio")
    await press("[data-response-more]")
    await fill("[data-response-min]", "2")
    await fill("[data-response-max]", "1")
    const insert = body().querySelector<HTMLButtonElement>("[data-response-insert]")!

    expect(insert.disabled).toBe(false)
    expect(body().querySelector("[data-response-settings-error]")).not.toBeNull()
    await click(insert)
    expect(cards.payload()).toBe(untouched(official))
    expect(body().querySelector("[data-response-settings-error]")).not.toBeNull()
  })

  it("«Dato del sistema» inserta el dato por su nombre en el cursor y se deshace de una vez", async () => {
    const official = officialTemplate()
    const cards = await mountCards(official)
    await focusAt(cardEditor(PREREQUISITES), "start")

    fireEvent.keyDown(buttonIn(toolbarOf(PREREQUISITES), "Dato del sistema")!, { key: "Enter" })
    await settle()
    await click([...body().querySelectorAll('[role="menuitem"]')].find((item) => item.textContent?.trim() === "Nombre de la asignatura"))

    const content = fieldContent(cards.payload(), PREREQUISITES_KEY)
    expect(nodesOfType(content, "variable").map((node) => [node.attrs?.id, node.attrs?.label])).toEqual([["nombre_asignatura", "Nombre de la asignatura"]])
    expect(textbox(cardOfId(PREREQUISITES)).textContent).toBe("Nombre de la asignaturaNinguno")
    expect(changedFields(parsed(untouched(official)), parsed(cards.payload()))).toEqual([PREREQUISITES_KEY])

    await run(() => cards.draft().undo())
    expect(cards.payload()).toBe(untouched(official))
  })

  it("Ctrl+Z y Ctrl+Y dentro del texto usan el deshacer del constructor", async () => {
    const official = officialTemplate()
    const cards = await mountCards(official)
    const editor = cardEditor(ETHICS)
    await focusAt(editor, "start")
    await type(editor, "Hola ")

    fireEvent.keyDown(textbox(cardOfId(ETHICS)), { key: "z", ctrlKey: true })
    await settle()
    expect(cards.payload()).toBe(untouched(official))
    expect(textbox(cardOfId(ETHICS)).textContent).toMatch(/^Se aplicará/)

    fireEvent.keyDown(textbox(cardOfId(ETHICS)), { key: "y", ctrlKey: true })
    await settle()
    expect(textOf(fieldContent(cards.payload(), "conducta_etica"))).toMatch(/^Hola Se aplicará/)
  })

  it("fuera de las tarjetas, la herramienta de respuesta sigue igual: botón de icono, sus tipos, «Cómo se muestra» y «Insertar» apagado con un ajuste mal puesto", async () => {
    const handle = createRef<FreeTextEditorHandle>()
    render(<FreeTextEditor ref={handle} id="campo" label="Campo" value={{ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Lugar: " }] }] }} toolbar={false} />)
    await settle()
    render(<TemplateResponseTool editor={handle.current!.editor} />)
    const trigger = body().querySelector<HTMLButtonElement>('button[aria-label="Tipo de respuesta"]')!

    expect(trigger.textContent).toBe("")
    await click(trigger)
    expect(radios().map((item) => item.textContent?.trim())).toEqual(["Texto", "Respuesta corta", "Elegir una", "Elegir varias", "Escala lineal", "Fecha", "Hora", "Número"])
    await pick("Elegir una")
    await press("[data-response-more]")
    expect(popover().textContent).toContain("Cómo se muestra")
    await pick("Elegir varias")
    await fill("[data-response-min]", "2")
    await fill("[data-response-max]", "1")
    expect(body().querySelector<HTMLButtonElement>("[data-response-insert]")!.disabled).toBe(true)
  })
})
