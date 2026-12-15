import { readFileSync } from "node:fs"
import path from "node:path"
import { act, fireEvent, render } from "@testing-library/react"
import { createRef, useEffect, useEffectEvent, type ComponentProps, type RefObject } from "react"
import { expect, vi } from "vitest"
import type { TemplateDraftPayload, TemplatePayload } from "@/api/template"
import { chooseMenuItem, settle } from "@/components/domain/configuration/templateBuilderTesting"
import { TemplateFormBuilder, type TemplateFormBuilderHandle } from "@/components/domain/configuration/TemplateFormBuilder"
import { TemplateFormCard } from "@/components/domain/configuration/TemplateFormCard"
import { useTemplateDraft, type TemplateDraft } from "@/components/domain/configuration/useTemplateDraft"
import { createWrapper } from "@/test/render"
import type { FieldResponsible } from "@/types/configuration"
import { emptyResponse, type ResponseDisplay } from "@silabos/shared/lib/responseKinds"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

type Template = NonNullable<TemplatePayload["template"]>
type FormProps = Omit<ComponentProps<typeof TemplateFormBuilder>, "ref">
type Notation = Record<string, unknown> & { tipo?: string }
type OfficialField = { clave: string; etiqueta: string; quien_llena: FieldResponsible; contenido: Notation[]; ayuda?: string }
type OfficialSection = { clave: string; titulo: string; orientacion: "vertical" | "horizontal"; campos: OfficialField[] }
type Official = { documento: { titulo: { texto: string } }; tablas: Record<string, Notation>; secciones: OfficialSection[]; campos_docente: string[] }

const folder = path.resolve(process.cwd(), "../api/src/server/configuration")
const official = JSON.parse(readFileSync(path.join(folder, "officialTemplate.json"), "utf8")) as Official

const paragraph = (content: DocumentNode[] = []): DocumentNode => ({ type: "paragraph", attrs: { textAlign: "left" }, ...(content.length ? { content } : {}) })
const options = (value: unknown) => Object.entries((value ?? {}) as Record<string, string>).map(([key, title]) => ({ const: key, title }))
const inline = (entry: Notation): DocumentNode[] => {
  if (typeof entry.respuesta === "string") {
    const display = typeof entry.mostrar_como === "string" ? { display: entry.mostrar_como as ResponseDisplay } : {}
    return [emptyResponse(entry.respuesta, options(entry.opciones), display, typeof entry.id === "string" ? { id: entry.id } : {})]
  }
  const text: DocumentNode[] = typeof entry.texto === "string" ? [{ type: "text", text: entry.texto, ...(entry.negrita ? { marks: [{ type: "bold" }] } : {}) }] : []
  const variable: DocumentNode[] = typeof entry.variable === "string" ? [{ type: "variable", attrs: { id: entry.variable, label: entry.variable } }] : []
  return [...text, ...variable, ...((entry.contenido as Notation[] | undefined) ?? []).flatMap(inline)]
}
const empty = (data: Notation): unknown => {
  if (data.tipo === "lista") return Array.from({ length: Number(data.inicial ?? data.minimo ?? 0) }, () => (data.elemento ? empty(data.elemento as Notation) : values(data.campos)))
  if (data.tipo === "grupo") return values(data.campos)
  return data.tipo === undefined || String(data.tipo).startsWith("texto") ? "" : null
}
const values = (fields: unknown): Record<string, unknown> => Object.fromEntries(Object.entries((fields ?? {}) as Record<string, Notation>).map(([key, data]) => [key, empty(data)]))
const block = (entry: Notation): DocumentNode => {
  if (entry.tipo === "lista_viñetas") return { type: "bulletList", content: (entry.elementos as Notation[]).map((item) => ({ type: "listItem", content: [paragraph(inline(item))] })) }
  if (entry.tipo === "tabla") {
    const rows = entry.filas as Array<{ celdas: Notation[] }>
    return { type: "table", content: rows.map((row) => ({ type: "tableRow", content: row.celdas.map((cell) => ({ type: "tableCell", content: Array.isArray(cell.contenido) ? (cell.contenido as Notation[]).map(block) : [paragraph(inline(cell))] })) })) }
  }
  if (entry.tipo === "tabla_definida") {
    const table = official.tablas[String(entry.tabla)]!
    return { type: "documentBlock", attrs: { kind: entry.tabla as string, props: {}, value: values(table.campos) } }
  }
  return paragraph(inline(entry))
}

export const officialTemplate = (): Template => ({
  id: "oficial",
  name: "Plantilla institucional de sílabo",
  description: null,
  titleBlock: { text: official.documento.titulo.texto },
  sections: official.secciones.map((section) => ({
    id: `s-${section.clave}`,
    key: section.clave,
    title: section.titulo,
    orientation: section.orientacion === "horizontal" ? "landscape" : "portrait",
    fields: section.campos.map((field) => ({
      id: `f-${field.clave}`,
      key: field.clave,
      label: field.etiqueta,
      quien_llena: field.quien_llena,
      ...(official.campos_docente.includes(field.clave) ? { teacher_only: true } : {}),
      content: { type: "doc", content: field.contenido.map(block) },
      ...(field.ayuda ? { help: field.ayuda } : {}),
    })),
  })),
})

export const withStaleCondition = (template: Template, key: string): Template => ({
  ...template,
  sections: template.sections.map((section) => ({ ...section, fields: section.fields.map((field) => (field.key === key ? { ...field, show_if: { response: "ya_no_esta", options: ["o1"] } } : field)) })),
})

export const fieldsOf = (payload: TemplateDraftPayload): Record<string, string> =>
  Object.fromEntries(payload.sections.flatMap((section) => section.fields.map((field) => [field.key, JSON.stringify(field)])))

export const changedFields = (before: TemplateDraftPayload, after: TemplateDraftPayload): string[] => {
  const first = fieldsOf(before)
  const second = fieldsOf(after)
  return [...new Set([...Object.keys(first), ...Object.keys(second)])].filter((key) => first[key] !== second[key])
}

export const card = (id: string): HTMLElement => {
  const element = document.body.querySelector<HTMLElement>(`[data-field-card="${id}"]`)
  expect(element, id).toBeTruthy()
  return element!
}
export const sectionCard = (id: string): HTMLElement => {
  const element = document.body.querySelector<HTMLElement>(`[data-section-card="${id}"]`)
  expect(element, id).toBeTruthy()
  return element!
}
export const cardButton = (root: ParentNode, label: string): HTMLButtonElement | null => root.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)
export const buttonIn = (root: ParentNode, text: string): HTMLButtonElement | undefined =>
  [...root.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent?.trim() === text)
export const pick = async (target: HTMLElement): Promise<void> => {
  fireEvent.pointerDown(target)
  fireEvent.click(target)
  await settle()
}
export const openMenu = async (trigger: Element | null | undefined): Promise<void> => {
  expect(trigger).toBeTruthy()
  fireEvent.keyDown(trigger!, { key: "Enter" })
  await settle()
}
export const settingsOf = (): HTMLElement | null => document.body.querySelector<HTMLElement>("[data-card-settings]")
export const openCardMenu = async (cardId: string): Promise<HTMLElement> => {
  fireEvent.pointerDown(card(cardId))
  await openMenu(card(cardId).querySelector("[data-card-settings-open]"))
  const menu = document.body.querySelector<HTMLElement>('[role="menu"]')
  expect(menu, cardId).toBeTruthy()
  return menu!
}
const CARD_FOOTER: Record<string, string> = { Obligatoria: "[data-card-required]", Duplicar: "[data-card-duplicate]", Eliminar: "[data-card-delete]" }
export const chooseInCardMenu = async (cardId: string, text: string): Promise<void> => {
  const footer = CARD_FOOTER[text]
  if (footer) {
    fireEvent.pointerDown(card(cardId))
    await settle()
    const control = card(cardId).querySelector<HTMLElement>(footer)
    expect(control, `${cardId} ${text}`).toBeTruthy()
    await pick(control!)
    return
  }
  await openCardMenu(cardId)
  await chooseMenuItem(text)
}
export const removeDialog = (): HTMLElement | null => document.body.querySelector<HTMLElement>("[data-remove-dialog]")
export const confirmRemove = async (): Promise<void> => pick(buttonIn(removeDialog()!, "Eliminar")!)
export const openSettings = async (cardId: string): Promise<HTMLElement> => {
  await chooseInCardMenu(cardId, "Más ajustes…")
  const panel = settingsOf()
  expect(panel, cardId).toBeTruthy()
  return panel!
}
export const sectionAdd = (sectionId: string): HTMLButtonElement | null => document.body.querySelector<HTMLButtonElement>(`[data-form-section="${sectionId}"] [data-section-add]`)
export const addQuestion = async (sectionId: string): Promise<void> => pick(sectionAdd(sectionId)!)
export const addSectionAfter = async (sectionId: string): Promise<void> => {
  await pick(sectionCard(sectionId).querySelector<HTMLElement>("[data-section-title]")!)
  await pick(sectionCard(sectionId).querySelector<HTMLElement>("[data-section-aside] button")!)
}
export const typeIn = async (element: Element | null | undefined, value: string): Promise<void> => {
  expect(element).toBeTruthy()
  fireEvent.change(element!, { target: { value } })
  await settle()
}

export const mountForm = async (props: FormProps) => {
  const handle = createRef<TemplateFormBuilderHandle>()
  const callbacks = { onChanged: vi.fn(), onDirty: vi.fn(), onLeave: vi.fn() }
  const view = render(<TemplateFormBuilder ref={handle} {...callbacks} {...props} />, { wrapper: createWrapper() })
  await settle()
  await act(async () => {
    if (vi.isFakeTimers()) await vi.advanceTimersByTimeAsync(0)
  })

  return { handle, ...callbacks, payload: () => handle.current!.payload(), unmount: view.unmount }
}

type CardProps = { template: Template; fieldId: string }

function CardHarness({ template, fieldId, draftRef }: CardProps & { draftRef: RefObject<TemplateDraft | null> }) {
  const draft = useTemplateDraft({ template })
  const begin = useEffectEvent((): void => draft.start())
  useEffect(() => {
    begin()
  }, [])
  useEffect(() => {
    draftRef.current = draft
  })
  const section = draft.sections.find((item) => item.fields.some((field) => field.id === fieldId))
  if (!section) return null
  const index = section.fields.findIndex((field) => field.id === fieldId)
  return (
    <TemplateFormCard
      draft={draft}
      section={section}
      field={section.fields[index]!}
      number={String(index + 1)}
      problems={[]}
      selected
      autoFocus={false}
      onSelect={() => {}}
      onCreated={() => {}}
      onRemoved={() => {}}
    />
  )
}

export const mountCard = async (props: CardProps) => {
  const draftRef = createRef<TemplateDraft | null>() as RefObject<TemplateDraft | null>
  const view = render(<CardHarness {...props} draftRef={draftRef} />, { wrapper: createWrapper() })
  await settle()

  return { draft: () => draftRef.current!, payload: () => draftRef.current!.payload(), unmount: view.unmount }
}
