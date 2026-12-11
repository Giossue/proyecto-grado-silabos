import { describe, expect, it } from "vitest"
import type { Prisma } from "../../generated/prisma/client"
import { presentSections } from "../configuration/templatePresentation"
import { fakeDb } from "./testing"
import { createTemplateStore, loadBuilderTemplate } from "./templateStore"

const TEMPLATE = "0195e7a0-0000-7000-8000-0000000000aa"

const DEFINITION = { document: {}, variables: { materia: { source: "identification.subject" } }, blocks: {}, teacher_fields: ["anterior"], field_help: { anterior: "Vieja" }, field_conditions: { anterior: { response: "r", options: ["o1"] } } }
const FORM = {
  secciones: [
    { clave: "datos", titulo: "Datos", preguntas: [{ clave: "tema", nombre: "Tema", tipo: "corta", obligatoria: true, ayuda: "Una línea", ia_puede_leer: true }, { clave: "resumen", nombre: "Resumen", tipo: "parrafo", obligatoria: false, ia_puede_leer: false }] },
    { clave: "cierre", titulo: "Cierre", preguntas: [] },
  ],
}

function templateRows(query: Prisma.Sql): unknown[] {
  if (query.text.includes("from plantilla_silabo")) return [{ id: TEMPLATE, modifiedAt: "2026-11-25 20:15:00+00", definition: JSON.stringify(DEFINITION), form: JSON.stringify(FORM) }]
  if (query.text.includes("from secciones_plantilla")) {
    return [
      { id: "s1", clave: "datos", titulo: "Datos", orientacion: null, posicion: 1 },
      { id: "s2", clave: "plan", titulo: "Plan", orientacion: "landscape", posicion: 2 },
    ]
  }
  if (query.text.includes("from campos_plantilla")) return [{ id: "b1", section_id: "s1", clave: "nombre", titulo: "Nombre", posicion: 3 }]
  if (query.text.includes("from definiciones_campo")) {
    return [
      { id: "f1", block_id: "b1", quien_llena: "docente", contenido: '{"type":"text"}', clave: "nombre", titulo: "Nombre" },
      { id: "f2", block_id: "b1", quien_llena: "carrera", contenido: null, clave: null, titulo: null },
    ]
  }
  return []
}

describe("loadBuilderTemplate", () => {
  it("builds sections, blocks and fields in the stored order", async () => {
    const { db, queries } = fakeDb(templateRows)
    const template = await loadBuilderTemplate(db)
    expect(template?.id).toBe(TEMPLATE)
    expect(template?.modifiedAt).toBe("2026-11-25 20:15:00+00")
    expect(template?.sections.map((section) => [section.key, section.orientation, section.position])).toEqual([
      ["datos", "portrait", 1],
      ["plan", "landscape", 2],
    ])
    expect(template?.sections[0].blocks).toEqual([
      {
        id: "b1",
        key: "nombre",
        title: "Nombre",
        position: 3,
        fields: [
          { id: "f1", blockId: "b1", key: "nombre", label: "Nombre", responsible: "docente", content: { type: "text" } },
          { id: "f2", blockId: "b1", key: "", label: "", responsible: "carrera", content: null },
        ],
      },
    ])
    expect(queries[0].text).not.toMatch(/for update/)
    expect(queries[1].text).toMatch(/order by posicion_seccion_plantilla asc, clave_seccion_plantilla asc$/)
    expect(queries[2].text).toMatch(/order by posicion_campo_plantilla asc, clave_campo_plantilla asc$/)
  })

  it("gives each field the initial text its question has in the form", async () => {
    const texto_inicial = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "El código de ética" }] }] }
    const form = { secciones: [{ clave: "datos", titulo: "Datos", preguntas: [{ clave: "nombre", nombre: "Nombre", tipo: "parrafo", obligatoria: true, ia_puede_leer: false, ajustes: { texto_inicial } }] }] }
    const rows = (query: Prisma.Sql) => (query.text.includes("from plantilla_silabo") ? [{ id: TEMPLATE, modifiedAt: null, definition: JSON.stringify(DEFINITION), form: JSON.stringify(form) }] : templateRows(query))
    const template = await loadBuilderTemplate(fakeDb(rows).db)

    expect(template?.sections[0]!.blocks[0]!.fields.map((field) => field.initialText)).toEqual([texto_inicial, undefined])
    expect(presentSections(template!, template!.definition)[0]!.fields).toMatchObject([{ key: "nombre", texto_inicial }, { key: "" }])
    const drawn = await createTemplateStore(fakeDb(rows).db).template()
    expect(drawn?.sections[0]!.blocks[0]!.fields[0]).toMatchObject({ initialText: texto_inicial, content: { type: "doc", content: [{ type: "paragraph" }] } })
  })

  it("locks the template row when asked", async () => {
    const { db, queries } = fakeDb(templateRows)
    await loadBuilderTemplate(db, true)
    expect(queries[0].text).toMatch(/limit 1 for update$/)
  })

  it("returns null without a template", async () => {
    expect(await loadBuilderTemplate(fakeDb(() => []).db)).toBeNull()
  })
})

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

    expect(definition).toEqual({ document: {}, variables: { materia: { source: "identification.subject" } }, blocks: {}, teacher_fields: ["tema", "resumen"], field_help: { tema: "Una línea" }, response_policy: "protected" })
  })

  it("has no sections with an empty or broken form, and is null without a template", async () => {
    for (const form of ['{"secciones": []}', '{"secciones": "no"}']) {
      const { db } = fakeDb(() => [{ id: TEMPLATE, modifiedAt: null, definition: JSON.stringify(DEFINITION), form }])
      expect((await createTemplateStore(db).template())?.sections).toEqual([])
    }
    expect(await createTemplateStore(fakeDb(() => []).db).template()).toBeNull()
  })
})
