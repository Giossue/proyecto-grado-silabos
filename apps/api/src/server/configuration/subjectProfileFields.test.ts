// @vitest-environment node
import { describe, expect, it } from "vitest"
import { officialTemplate } from "../ai/testing"
import { profileComplete, profileFields, profileProgress, profileTemplates, profileValues, type ProfileContext } from "./subjectProfileFields"
import { fakeTemplateStore, goldenTemplate, writtenCareerFields } from "./testing"

const SUBJECT = "01a1c5bc-7cbf-7091-860c-63a02b91e998"
const paragraph = (...content: unknown[]) => (content.length ? { type: "paragraph", content } : { type: "paragraph" })
const doc = (...content: unknown[]) => ({ type: "doc", content })
const text = (value: string) => ({ type: "text", text: value })
const response = (kind: string, value: unknown, options: unknown[] = []) => ({ type: "response", attrs: { kind, options, value } })
const OPTIONS = [{ const: "o1", title: "Aula" }]

const contents = { vacio: doc(paragraph()), otro: doc(paragraph()), puesta: doc(paragraph(response("una", null, OPTIONS))) }
const id = (key: keyof typeof contents) => `01a1c5ba-9999-7000-8000-${String(Object.keys(contents).indexOf(key) + 1).padStart(12, "0")}`

const context = (stored: Partial<Record<keyof typeof contents, unknown>>): ProfileContext => {
  const golden = goldenTemplate()
  const fields = Object.entries(contents).map(([key, content]) => ({ id: id(key as keyof typeof contents), blockId: "b", key, label: key, responsible: "carrera", content }))
  const template = { ...golden, sections: [{ ...golden.sections[0]!, blocks: [{ id: "b", key: "prueba", title: "Prueba", position: 1, fields }] }] }
  const values = Object.entries(stored).map(([key, value]) => ({ fieldId: id(key as keyof typeof contents), subjectId: SUBJECT, value }))

  return { template, definition: template.definition, store: fakeTemplateStore({ template, values }) }
}
const progress = async (stored: Parameters<typeof context>[0]) => (await profileProgress(context(stored), [SUBJECT])).get(SUBJECT)

describe("avance del proyecto de carrera de una materia", () => {
  it("los campos vacíos no quedan pendientes y el docente los edita", async () => {
    expect(await progress({})).toEqual({ filled: 3, total: 3 })
    expect((await profileComplete(context({}), [SUBJECT])).get(SUBJECT)).toBe(true)
    const values = await profileValues(context({}), SUBJECT)
    expect(values.get(id("vacio"))).toBeUndefined()
    const templates = await profileTemplates(context({}), SUBJECT)
    expect(templates[id("vacio")]).toMatchObject({ type: "doc", attrs: { teacherEdits: true } })
    expect(JSON.stringify(templates[id("vacio")])).not.toContain("response")
  })

  it("los valores vacíos existentes tampoco quedan pendientes", async () => {
    expect(await progress({ vacio: doc(paragraph(), paragraph()), otro: doc(paragraph(text("   "))) })).toEqual({ filled: 3, total: 3 })
  })

  it("con texto o con un espacio «Texto libre» guardado, el proyecto queda completo", async () => {
    const stored = { vacio: doc(paragraph(text("Apuntes"))), otro: doc(paragraph(response("texto", ""))) }
    expect(await progress(stored)).toEqual({ filled: 3, total: 3 })
    expect((await profileComplete(context(stored), [SUBJECT])).get(SUBJECT)).toBe(true)
  })

  it("conserva el texto guardado y lee sin espacios una elección que Coordinación dejó", async () => {
    const stored = { vacio: doc(paragraph(text("Contenido de coordinación"))), otro: doc(paragraph(response("varias", [], OPTIONS))) }
    const values = await profileValues(context(stored), SUBJECT)
    expect(JSON.stringify(values.get(id("vacio")))).toContain("Contenido de coordinación")
    expect(JSON.stringify(values.get(id("otro")))).not.toContain("response")
  })

  it("una elección sin opciones ya no deja el campo pendiente", async () => {
    expect(await progress({ vacio: doc(paragraph(response("una", null))), otro: doc(paragraph(response("varias", [], OPTIONS))) })).toEqual({ filled: 3, total: 3 })
  })

  it("un valor antiguo guardado por materia ya no cambia lo que recibe el docente", async () => {
    const stored = { vacio: { ...doc(paragraph(text("Cerrado por Coordinación"))), attrs: { teacherLocked: true } }, otro: doc(paragraph(text("Opciones")), paragraph(response("varias", [], OPTIONS))) }
    const store = context(stored).store
    let reads = 0
    const counted = { ...context(stored), store: { ...store, subjectValues: async (subjectId: string) => (reads++, store.subjectValues(subjectId)) } }

    expect(await profileTemplates(counted, SUBJECT)).toEqual(await profileTemplates(context({}), SUBJECT))
    expect(reads).toBe(0)
  })

  it("una respuesta que puso Administración en la plantilla la sigue contestando el docente", async () => {
    const templates = await profileTemplates(context({}), SUBJECT)
    expect(JSON.stringify(templates[id("puesta")])).toContain("response")
    expect((templates[id("puesta")] as { attrs?: unknown }).attrs).toBeUndefined()
  })
})

// A field nobody can decide would keep the convocation closed for good.
describe("con la plantilla oficial, todo campo Editable se puede definir", () => {
  const template = officialTemplate()
  const official = (values: ReturnType<typeof writtenCareerFields>) => ({ template, definition: template.definition, store: fakeTemplateStore({ template, values }) })
  const pieces = [
    ["escribiendo", { type: "text", text: "Escrito" }],
    ["con «Texto libre»", { type: "response", attrs: { kind: "texto", options: [], value: "" } }],
  ] as const

  it.each(pieces)("%s en cada hueco", async (_, piece) => {
    const total = profileFields(official([])).length
    const before = (await profileProgress(official([]), [SUBJECT])).get(SUBJECT)!
    const after = (await profileProgress(official(writtenCareerFields(template, [SUBJECT], piece as never)), [SUBJECT])).get(SUBJECT)!

    expect(total).toBeGreaterThan(0)
    expect(before.filled).toBe(total)
    expect(after).toEqual({ filled: total, total })
  })
})
