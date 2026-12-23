import { describe, expect, it } from "vitest"
import type { Prisma } from "../../generated/prisma/client"
import { fakeDb } from "./testing"
import { createTemplateStore, loadTemplate, loadTemplateForm } from "./templateStore"

const TEMPLATE = "0195e7a0-0000-7000-8000-0000000000aa"

const DEFINITION = { document: {}, variables: { materia: { source: "identification.subject" } }, blocks: {}, teacher_fields: ["anterior"], field_help: { anterior: "Vieja" }, field_conditions: { anterior: { response: "r", options: ["o1"] } } }
const FORM = {
  secciones: [
    { clave: "datos", titulo: "Datos", preguntas: [{ clave: "tema", nombre: "Tema", tipo: "corta", obligatoria: true, ayuda: "Una línea" }, { clave: "resumen", nombre: "Resumen", tipo: "parrafo", obligatoria: false }] },
    { clave: "cierre", titulo: "Cierre", preguntas: [] },
  ],
}

function templateRows(query: Prisma.Sql): unknown[] {
  if (query.text.includes("from plantilla_silabo")) return [{ id: TEMPLATE, modifiedAt: "2026-11-25 20:15:00+00", definition: JSON.stringify(DEFINITION), form: JSON.stringify(FORM) }]
  return []
}

describe("createTemplateStore", () => {
  it("draws the form of the template: one section per section, one field per question", async () => {
    const { db, queries } = fakeDb(templateRows)
    const template = await createTemplateStore(db).template()

    expect(template).toMatchObject({ id: TEMPLATE, modifiedAt: "2026-11-25 20:15:00+00" })
    expect(template?.sections.map(({ id, key, title, orientation, position }) => [id, key, title, orientation, position])).toEqual([
      ["datos", "datos", "Datos", "portrait", 1],
      ["cierre", "cierre", "Cierre", "portrait", 2],
    ])
    const [tema, resumen] = template!.sections[0].blocks
    expect(tema).toEqual({
      id: "tema",
      key: "tema",
      title: "Tema",
      position: 1,
      fields: [{ id: "tema", blockId: "tema", key: "tema", label: "Tema", responsible: "docente", content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "texto", options: [], value: "", singleLine: true } }] }] } }],
    })
    expect(resumen.fields[0].content).toEqual({ type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "texto", options: [], value: "", required: false, format: true } }] }] })
    expect(queries).toHaveLength(1)
  })

  it("takes the help and who answers from the form, and drops what only the old fields used", async () => {
    const definition = (await createTemplateStore(fakeDb(templateRows).db).template())!.definition

    expect(definition).toEqual({ document: {}, variables: { materia: { source: "identification.subject" } }, blocks: {}, teacher_fields: ["tema", "resumen"], field_help: { tema: "Una línea" }, library_sections: [], response_policy: "protected" })
  })

  it("starts the initial text of a question in its field, and keeps the form it was drawn from", async () => {
    const texto_inicial = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "El código de ética" }] }] }
    const form = { secciones: [{ clave: "datos", titulo: "Datos", ia_puede_leer: true, preguntas: [{ clave: "nombre", nombre: "Nombre", tipo: "parrafo", obligatoria: true, ajustes: { texto_inicial } }] }] }
    const template = await createTemplateStore(fakeDb(() => [{ id: TEMPLATE, modifiedAt: null, definition: JSON.stringify(DEFINITION), form: JSON.stringify(form) }]).db).template()

    expect(template?.sections[0]!.blocks[0]!.fields[0]).toMatchObject({ initialText: texto_inicial, content: { type: "doc", content: [{ type: "paragraph" }] } })
    expect(template?.form).toEqual(form)
  })

  it("sends to the library the sections with a table of books, whatever the stored definition says", async () => {
    const answer = { type: "tableCell", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "texto", options: [], value: "", id: "t" } }] }] }
    const cuadricula = { type: "table", content: [{ type: "tableRow", attrs: { repeat: { id: "fila", library: true } }, content: [answer] }] }
    const form = { secciones: [...FORM.secciones, { clave: "libros", titulo: "Libros", preguntas: [{ clave: "basica", nombre: "Básica", tipo: "tabla", obligatoria: true, ajustes: { cuadricula } }] }] }
    const template = await createTemplateStore(fakeDb(() => [{ id: TEMPLATE, modifiedAt: null, definition: JSON.stringify({ ...DEFINITION, library_sections: ["bibliografia"] }), form: JSON.stringify(form) }]).db).template()

    expect(template?.definition.library_sections).toEqual(["libros"])
  })

  it("locks the template row only when asked", async () => {
    const { db, queries } = fakeDb(templateRows)
    await loadTemplate(db)
    await loadTemplate(db, true)
    expect(queries[0].text).not.toMatch(/for update/)
    expect(queries[1].text).toMatch(/limit 1 for update$/)
  })

  it("has no sections with an empty or broken form, and is null without a template", async () => {
    for (const form of ['{"secciones": []}', '{"secciones": "no"}']) {
      const { db } = fakeDb(() => [{ id: TEMPLATE, modifiedAt: null, definition: JSON.stringify(DEFINITION), form }])
      expect((await createTemplateStore(db).template())?.sections).toEqual([])
    }
    expect(await createTemplateStore(fakeDb(() => []).db).template()).toBeNull()
  })
})

describe("template kept in memory", () => {
  const stored = { version: "1", form: FORM as unknown }
  const answering = () =>
    fakeDb((query) => {
      const known = query.values.includes(stored.version)
      return [{ id: TEMPLATE, modifiedAt: null, version: stored.version, definition: known ? null : JSON.stringify(DEFINITION), form: known ? null : JSON.stringify(stored.form) }]
    })
  const change = (version: string, titulo: string) => Object.assign(stored, { version, form: { secciones: [{ clave: "datos", titulo, preguntas: [] }] } })

  it("draws the template once while its row stays the same, and again as soon as it changes", async () => {
    const { db, queries } = answering()
    const first = await loadTemplate(db)
    expect(await createTemplateStore(answering().db).template()).toBe(first)
    expect(await loadTemplate(db)).toBe(first)
    expect(queries).toHaveLength(2)
    change("2", "Otro título")
    const second = await loadTemplate(db)
    expect(second?.sections.map((section) => section.title)).toEqual(["Otro título"])
    expect(await loadTemplate(db)).toBe(second)
  })

  it("keeps the form the same way", async () => {
    const first = await loadTemplateForm(answering().db)
    expect(first).toEqual(stored.form)
    expect(await loadTemplateForm(answering().db)).toBe(first)
    change("3", "Nuevo")
    expect(await loadTemplateForm(answering().db)).toEqual(stored.form)
  })

  it("reads everything again when it locks the row", async () => {
    const kept = await loadTemplate(answering().db)
    const locked = await loadTemplate(answering().db, true)
    expect(locked).not.toBe(kept)
    expect(locked).toEqual(kept)
  })

  it("cannot be modified by who reads it", async () => {
    const template = await loadTemplate(answering().db)
    expect(() => template!.sections.push(template!.sections[0]!)).toThrow(TypeError)
    expect(() => Object.assign(template!.definition, { teacher_fields: [] })).toThrow(TypeError)
  })
})
