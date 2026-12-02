// @vitest-environment node
import { describe, expect, it } from "vitest"
import { officialDefinition, officialSections } from "./officialTemplate"
import { phpShape, type PhpRecord } from "./phpValues"
import { profileTemplates } from "./subjectProfileFields"
import { DraftRequest, prepareDraft, toRuntime } from "./templateDraft"
import { syllabusSectionPayload, teacherEditable, type SyllabusTemplate } from "./templatePresentation"
import { templateExport } from "./templateReads"
import { careerResponse, normalizeFieldDocument, resolveDocument, type TemplateDefinition } from "./templateRuntime"
import { draftDocument } from "../syllabus/draftField"
import { fakeTemplateStore } from "./testing"

const request = new Request("https://silabos.ueb.edu.ec/")

function officialTemplate(definition: TemplateDefinition = officialDefinition(), teacherFields?: string[]): SyllabusTemplate {
  const used = teacherFields === undefined ? definition : { ...definition, teacher_fields: teacherFields }
  return {
    id: "01a1c5ba-10b4-7129-925f-6f0b8c3d2e11",
    modifiedAt: null,
    definition: used,
    sections: officialSections().map((section, s) => ({
      id: `section-${s}`,
      key: section.key,
      title: section.title,
      orientation: section.orientation,
      position: s + 1,
      blocks: section.fields.map((field, f) => ({
        id: `block-${s}-${f}`,
        key: field.key,
        title: field.label ?? field.key,
        position: f + 1,
        fields: [{ id: `field-${s}-${f}`, blockId: `block-${s}-${f}`, key: field.key, label: field.label ?? field.key, responsible: field.responsible, content: field.content }],
      })),
    })),
  }
}

function asJson(value: unknown): PhpRecord {
  return JSON.parse(JSON.stringify(phpShape(value))) as PhpRecord
}

function fieldOf(key: string) {
  return officialSections()
    .flatMap((section) => section.fields)
    .find((field) => field.key === key)!
}

type Row = { resultado: string; nivel: string | null; perfil: string }

function blockDocument(rows: Row[], attrs?: PhpRecord): PhpRecord {
  return {
    type: "doc",
    ...(attrs === undefined ? {} : { attrs }),
    content: [{ type: "documentBlock", attrs: { kind: "contribucion_perfil", props: [], value: { filas: rows } } }],
  }
}

const paragraph = (text: string): PhpRecord => ({ type: "paragraph", attrs: { textAlign: "left" }, ...(text === "" ? {} : { content: [{ type: "text", text }] }) })
const header = (text: string, colspan = 1, rowspan = 1): PhpRecord => ({ type: "tableHeader", attrs: { colspan, rowspan }, content: [paragraph(text)] })
const cell = (text: string): PhpRecord => ({ type: "tableCell", attrs: { colspan: 1, rowspan: 1 }, content: [paragraph(text)] })

function oldTable(rows: string[][]): PhpRecord {
  return {
    type: "doc",
    content: [
      {
        type: "table",
        content: [
          {
            type: "tableRow",
            content: [
              header("Resultados de aprendizaje de la asignatura", 1, 2),
              header("Nivel de contribución (resultados de aprendizaje del perfil de egreso de la carrera)", 3),
              header("Resultados de aprendizaje que aportan al perfil de egreso de la carrera", 1, 2),
            ],
          },
          { type: "tableRow", content: [header("ALTA (A)"), header("MEDIA (M)"), header("BAJA (B)")] },
          ...rows.map((texts) => ({ type: "tableRow", content: texts.map(cell) })),
        ],
      },
    ],
  }
}

function textOf(node: PhpRecord): string {
  if (node.type === "text") return String(node.text ?? "")
  if (node.type === "hardBreak") return "\n"
  const children = (node.content as PhpRecord[] | undefined) ?? []
  return children.map(textOf).join(node.type === "tableCell" || node.type === "tableHeader" ? "\n" : "")
}

function grid(document: PhpRecord): string[][] {
  const table = (document.content as PhpRecord[]).find((node) => node.type === "table")!
  return (table.content as PhpRecord[]).map((row) =>
    (row.content as PhpRecord[]).map((item) => {
      const attrs = (item.attrs ?? {}) as PhpRecord
      return `${item.type === "tableHeader" ? "H" : "C"}${Number(attrs.colspan ?? 1)}x${Number(attrs.rowspan ?? 1)}:${textOf(item)}`
    }),
  )
}

describe("point 9 is a repeatable table of the template", () => {
  it("the official template defines point 9 as a block with one level to choose per row", () => {
    const definition = officialDefinition()
    const block = definition.blocks.contribucion_perfil as PhpRecord
    const list = (block.value as PhpRecord).filas as PhpRecord
    const columns = (list.items as PhpRecord).properties as PhpRecord

    expect(normalizeFieldDocument(fieldOf("contribucion_perfil").content, definition).content).toEqual([
      expect.objectContaining({ type: "documentBlock", attrs: expect.objectContaining({ kind: "contribucion_perfil" }) }),
    ])
    expect(list).toMatchObject({ type: "array", minItems: 4, initial: 4, maxItems: 100 })
    expect(Object.keys(columns)).toEqual(["resultado", "nivel", "perfil"])
    expect(columns.resultado).toMatchObject({ type: "string", title: "Resultados de aprendizaje de la asignatura" })
    expect(columns.nivel).toMatchObject({
      type: "string",
      oneOf: [
        { const: "alta", title: "ALTA (A)" },
        { const: "media", title: "MEDIA (M)" },
        { const: "baja", title: "BAJA (B)" },
      ],
    })
    expect(columns.perfil).toMatchObject({ type: "string", title: "Resultados de aprendizaje que aportan al perfil de egreso de la carrera" })
  })

  it("the template JSON writes point 9 in short form, with the level as «opcion» pieces, and reads it back to the same block", () => {
    const definition = officialDefinition()
    const payload = asJson(templateExport(request, officialTemplate(definition), definition))
    const table = (payload.tablas as PhpRecord).contribucion_perfil as PhpRecord
    const design = JSON.stringify(table["diseño"])

    expect(table.titulo).toBe("Relación con el perfil de egreso")
    expect(design).toContain('{"campo":"nivel","opcion":"alta"}')
    expect(design).toContain('{"campo":"nivel","opcion":"media"}')
    expect(design).toContain('{"campo":"nivel","opcion":"baja"}')
    expect(new DraftRequest(prepareDraft(toRuntime(payload) as PhpRecord), definition).definition().blocks.contribucion_perfil).toEqual(definition.blocks.contribucion_perfil)
  })

  it("prints the same header as the old table and the «X» under the chosen level", () => {
    const definition = officialDefinition()
    const rows: Row[] = [
      { resultado: "Diseña aplicaciones web\ndinámicas", nivel: "media", perfil: "Aplicar teorías" },
      { resultado: "Conoce bases de datos", nivel: "baja", perfil: "Integrar conocimientos" },
      { resultado: "Abstrae problemas", nivel: "alta", perfil: "Incrementar sus conocimientos" },
      { resultado: "Sin nivel", nivel: null, perfil: "Desarrollar la creatividad" },
    ]
    const old = oldTable([
      ["Diseña aplicaciones web\ndinámicas", "", "X", "", "Aplicar teorías"],
      ["Conoce bases de datos", "", "", "X", "Integrar conocimientos"],
      ["Abstrae problemas", "X", "", "", "Incrementar sus conocimientos"],
      ["Sin nivel", "", "", "", "Desarrollar la creatividad"],
    ])

    expect(grid(resolveDocument(blockDocument(rows), {}, definition))).toEqual(grid(resolveDocument(old, {}, definition)))
  })

  it("Correquisitos starts with «Ninguno» written in the template", () => {
    const definition = officialDefinition()

    const content = normalizeFieldDocument(fieldOf("correquisitos_asignatura").content, definition).content as PhpRecord[]

    expect(content).toHaveLength(1)
    expect(content[0]).toMatchObject({ type: "paragraph", content: [{ type: "text", text: "Ninguno" }] })
  })

  it("the library verification is only the library signature, without a table", () => {
    const definition = officialDefinition()

    const content = normalizeFieldDocument(fieldOf("verificacion_bibliografia").content, definition).content as PhpRecord[]

    expect(content).toEqual([{ type: "paragraph", attrs: { textAlign: "left" }, content: [{ type: "variable", attrs: { id: "firma_bibliotecario", label: "firma_bibliotecario" } }] }])
    expect(resolveDocument({ type: "doc", content }, { firma_bibliotecario: "\n\n\n\nFirma de biblioteca" }, definition).content).toEqual([
      { type: "paragraph", attrs: { textAlign: "left" }, content: [{ type: "text", text: "\n\n\n\nFirma de biblioteca", marks: [] }] },
    ])
  })
})

describe("point 9 as a Coordinación field", () => {
  const COORDINATION = ["nombre_campus", "correquisitos_asignatura", "formacion_docente"]
  const SUBJECT = "01a1c5bc-7a00-7000-8000-0000000000aa"

  function coordinationField() {
    const template = officialTemplate(officialDefinition(), COORDINATION)
    const field = template.sections.flatMap((section) => section.blocks.flatMap((block) => block.fields)).find((item) => item.key === "contribucion_perfil")!
    return { field, template }
  }

  function teacherTemplates(template: SyllabusTemplate, fieldId: string, stored: PhpRecord) {
    return profileTemplates({ template, definition: template.definition, store: fakeTemplateStore({ template, values: [{ fieldId, subjectId: SUBJECT, value: stored }] }) }, SUBJECT)
  }

  const rows: Row[] = [{ resultado: "Analiza datos", nivel: "alta", perfil: "Aplicar teorías" }]

  it("Coordinación fills the table and the teacher receives it to edit, with «El docente puede editar» on", async () => {
    const { field, template } = coordinationField()
    const saved = careerResponse(field.content, blockDocument(rows), template.definition)
    const teacher = await teacherTemplates(template, field.id, saved)

    expect(JSON.stringify(saved)).toContain("Analiza datos")
    expect(teacherEditable(field, teacher)).toBe(true)
    const edited = draftDocument(field, teacher[field.id], blockDocument([{ ...rows[0]!, nivel: "baja" }]), template.definition)
    const value = ((edited.content as PhpRecord[])[0].attrs as PhpRecord).value as PhpRecord
    expect((value.filas as PhpRecord[])[0]).toEqual({ ...rows[0], nivel: "baja" })
  })

  it("an old saved value with «El docente puede editar» off no longer locks the table for the teacher", async () => {
    const { field, template } = coordinationField()
    const saved = careerResponse(field.content, blockDocument(rows, { teacherLocked: true }), template.definition)
    const teacher = await teacherTemplates(template, field.id, saved)

    expect(JSON.stringify(teacher)).not.toContain("teacherLocked")
    expect(JSON.stringify(teacher)).not.toContain("Analiza datos")
    expect(teacherEditable(field, teacher)).toBe(true)
  })
})

describe("point 9 values converted from the old table", () => {
  const rows: Row[] = [
    { resultado: "Diseña aplicaciones web\ndinámicas", nivel: "media", perfil: "Aplicar teorías" },
    { resultado: "Varias marcas", nivel: null, perfil: "Desarrollar la creatividad" },
  ]

  it.each([
    ["sin marcas", undefined],
    ["copiado de la plantilla", { teacherEdits: true, teacherDefault: true }],
    ["con texto propio", { ownText: true }],
  ])("the teacher reads a converted value %s as the block, ready to edit", (_name, attrs) => {
    const template = officialTemplate()
    const section = template.sections.find((item) => item.key === "perfil_egreso")!
    const stored = blockDocument(rows, attrs as PhpRecord | undefined)
    const payload = (syllabusSectionPayload(section, () => stored, {}, template.definition).fields as PhpRecord[])[0]

    expect(payload).toMatchObject({ teacher_editable: true })
    expect(payload).not.toHaveProperty("teacher_edits")
    const [block] = (payload.value as PhpRecord).content as PhpRecord[]
    expect(((block.attrs as PhpRecord).value as PhpRecord).filas).toEqual(rows.concat(Array.from({ length: 2 }, () => ({ resultado: "", nivel: null, perfil: "" }))))
  })
})
