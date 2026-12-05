import { describe, expect, it } from "vitest"
import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import { profileFields } from "../configuration/subjectProfileFields"
import { fakeTemplateStore, goldenTemplate, withFormation } from "../configuration/testing"
import { definitionHash } from "../ficha/definitionHash"
import { CAMPUS_FIELD, carryTeacherFields, COREQUISITES_FIELD, FORMATION_FIELD, formationDocument, documentText, joinedDocuments, teacherFieldKeys, teacherFieldText } from "./teacherFields"

const SYLLABUS = "0195e7a0-0000-7000-8000-000000000001"
const EMPTY = { type: "doc", content: [{ type: "paragraph", attrs: { textAlign: "left" } }] }

function paragraphs(...lines: string[]) {
  return { type: "doc", content: lines.map((line) => (line === "" ? { type: "paragraph" } : { type: "paragraph", content: [{ type: "text", text: line }] })) }
}

function recordingDb(reply: (query: Prisma.Sql) => unknown[] = () => []) {
  const queries: Prisma.Sql[] = []
  const record = (query: TemplateStringsArray | Prisma.Sql, ...values: unknown[]) => {
    const sql = query instanceof Prisma.Sql ? query : Prisma.sql(query, ...values)
    queries.push(sql)
    return sql
  }
  const db = {
    $queryRaw: async (query: TemplateStringsArray | Prisma.Sql, ...values: unknown[]) => reply(record(query, ...values)),
    $executeRaw: async (query: TemplateStringsArray | Prisma.Sql, ...values: unknown[]) => (record(query, ...values), 1),
  }
  return { db: db as unknown as Db, queries }
}

const text = (query: Prisma.Sql) => query.text.replace(/\s+/g, " ").trim()

/** The template of withFormation with the campus in place of the formation: a teacher field that is carried over. */
function withCampus() {
  const template = withFormation()
  for (const block of template.sections[0].blocks) {
    for (const field of block.fields) if (field.key === FORMATION_FIELD) Object.assign(field, { key: CAMPUS_FIELD, label: "Campus universitario" })
    if (block.key === FORMATION_FIELD) block.key = CAMPUS_FIELD
  }
  return { ...template, definition: { ...template.definition, teacher_fields: [CAMPUS_FIELD] } }
}

describe("teacher fields of the template", () => {
  it("reads the field keys the template marks as filled by the teacher", () => {
    expect(teacherFieldKeys(withFormation().definition)).toEqual([FORMATION_FIELD])
    expect(teacherFieldKeys(goldenTemplate().definition)).toEqual([])
  })

  it("keeps the teacher fields out of the Coordination subject profile and its ficha", () => {
    const template = withFormation()
    const keys = profileFields({ template, definition: template.definition, store: fakeTemplateStore({ template, values: [] }) }).map((field) => field.key)
    expect(keys).not.toContain(FORMATION_FIELD)
    expect(keys.length).toBeGreaterThan(0)
  })

  it("turns the formation text into one paragraph per line and back", () => {
    const document = formationDocument("Ingeniera en Sistemas\n\nMagíster en Redes")
    expect(document).toEqual({
      type: "doc",
      content: [
        { type: "paragraph", attrs: { textAlign: "left" }, content: [{ type: "text", text: "Ingeniera en Sistemas" }] },
        { type: "paragraph", attrs: { textAlign: "left" } },
        { type: "paragraph", attrs: { textAlign: "left" }, content: [{ type: "text", text: "Magíster en Redes" }] },
      ],
    })
    expect(documentText(document)).toBe("Ingeniera en Sistemas\n\nMagíster en Redes")
    expect(documentText(EMPTY)).toBe("")
    expect(documentText(null)).toBe("")
  })

  it("joins the formations of several teachers one below the other without repeating them", () => {
    expect(joinedDocuments([paragraphs("Magíster"), paragraphs(" "), paragraphs("Magíster"), paragraphs("Doctor")])).toEqual(
      paragraphs("Magíster", "", "Doctor"),
    )
    expect(documentText(joinedDocuments([paragraphs("Magíster"), paragraphs("Doctor")]))).toBe("Magíster\n\nDoctor")
    expect(joinedDocuments([EMPTY])).toBeNull()
  })
})

describe("carry over of the teacher fields", () => {
  const huella = definitionHash(EMPTY)

  it("fills an empty teacher field with the last value each current teacher wrote in that same field, joined and fingerprinted", async () => {
    const { db, queries } = recordingDb((query) => {
      const sql = text(query)
      if (sql.startsWith("select valores_campo.valor_campo_id as id, valores_campo.valor_campo::text as value")) return [{ id: "v1", value: JSON.stringify(EMPTY) }]
      if (sql.includes("order by silabos.guardado_en desc")) {
        return query.values.includes("t1") ? [{ value: JSON.stringify(EMPTY) }, { value: JSON.stringify(paragraphs("Magíster")) }, { value: JSON.stringify(paragraphs("Viejo")) }] : [{ value: JSON.stringify(paragraphs("Doctor")) }]
      }
      if (sql.startsWith("select docentes_vigentes_silabo.usuario_id")) return [{ id: "t1" }, { id: "t2" }]
      if (sql.startsWith("select valores_campo.valor_campo_id as id from valores_campo")) return [{ id: "v1" }]
      return []
    })
    await carryTeacherFields(db, SYLLABUS, withCampus(), () => "new-id")
    const lookup = queries.map(text).find((sql) => sql.includes("order by silabos.guardado_en desc")) ?? ""
    expect(lookup).toContain("campos_plantilla.clave_campo_plantilla = $1")
    expect(lookup).toContain("valores_campo.huella_definicion_campo = $2")
    expect(lookup).toContain("silabos.silabo_id <> $3::uuid")
    expect(lookup).toContain("ultima.enviado_por = $4::uuid")
    expect(lookup).toContain("greatest(asignacion.asignado_en, date_trunc('second', asignacion.actualizado_en)) <= silabos.iniciado_en")
    expect(lookup).not.toContain("cualquiera")
    const lookups = queries.filter((query) => text(query).includes("order by silabos.guardado_en desc"))
    expect(lookups.map((query) => query.values.slice(0, 3))).toEqual([
      [CAMPUS_FIELD, huella, SYLLABUS],
      [CAMPUS_FIELD, huella, SYLLABUS],
    ])
    const update = queries.find((query) => text(query).startsWith("update valores_campo"))
    expect(update && text(update)).toBe("update valores_campo set valor_campo = $1::jsonb, huella_definicion_campo = $2 where valores_campo.valor_campo_id = $3::uuid")
    expect(update?.values).toEqual([JSON.stringify(paragraphs("Magíster", "", "Doctor")), huella, "v1"])
  })

  it("carries the campus a teacher wrote before but never the formation or the corequisites, which the teacher writes in each syllabus", async () => {
    const template = withFormation()
    const block = "0195e7a0-0000-7000-8000-0000000000b2"
    template.sections[0].blocks.push({
      id: block,
      key: "campus_y_correquisitos",
      title: "",
      position: template.sections[0].blocks.length + 1,
      fields: [
        { id: "0195e7a0-0000-7000-8000-0000000000f2", blockId: block, key: CAMPUS_FIELD, label: "Campus universitario", responsible: "carrera", content: EMPTY },
        { id: "0195e7a0-0000-7000-8000-0000000000f3", blockId: block, key: COREQUISITES_FIELD, label: "Correquisitos", responsible: "carrera", content: EMPTY },
      ],
    })
    template.definition = { ...template.definition, teacher_fields: [CAMPUS_FIELD, COREQUISITES_FIELD, FORMATION_FIELD] }
    const { db, queries } = recordingDb((query) => (text(query).startsWith("select docentes_vigentes_silabo.usuario_id") ? [{ id: "t1" }] : []))
    await carryTeacherFields(db, SYLLABUS, template, () => "new-id")
    const carried = queries.filter((query) => text(query).includes("order by silabos.guardado_en desc")).map((query) => query.values[0])
    expect(carried).toEqual([CAMPUS_FIELD])
  })

  it("keeps a teacher field that already has text and does nothing when the template has no teacher fields", async () => {
    const filled = recordingDb((query) => (text(query).startsWith("select valores_campo.valor_campo_id as id, valores_campo.valor_campo::text") ? [{ id: "v1", value: JSON.stringify(paragraphs("Propia")) }] : []))
    await carryTeacherFields(filled.db, SYLLABUS, withCampus(), () => "new-id")
    expect(filled.queries).toHaveLength(1)
    const none = recordingDb()
    await carryTeacherFields(none.db, SYLLABUS, goldenTemplate(), () => "new-id")
    expect(none.queries).toEqual([])
  })

  it("leaves the field as it is when no current teacher wrote it before", async () => {
    const { db, queries } = recordingDb((query) => (text(query).startsWith("select docentes_vigentes_silabo.usuario_id") ? [{ id: "t1" }] : []))
    await carryTeacherFields(db, SYLLABUS, withCampus(), () => "new-id")
    expect(queries.map(text).some((sql) => sql.startsWith("update") || sql.startsWith("insert"))).toBe(false)
  })

  it("never fills the formation from another syllabus: the teacher writes it in each one", async () => {
    const { db, queries } = recordingDb((query) => {
      const sql = text(query)
      if (sql.startsWith("select valores_campo.valor_campo_id as id, valores_campo.valor_campo::text as value")) return [{ id: "v1", value: JSON.stringify(EMPTY) }]
      if (sql.includes("order by silabos.guardado_en desc")) return [{ value: JSON.stringify(paragraphs("Magíster")) }]
      if (sql.startsWith("select docentes_vigentes_silabo.usuario_id")) return [{ id: "t1" }]
      return []
    })
    await carryTeacherFields(db, SYLLABUS, withFormation(), () => "new-id")
    expect(queries).toEqual([])
  })
})

describe("the identification card shows the teacher field as the teacher sees it", () => {
  const NINGUNO = paragraphs("Ninguno")
  const cardDb = (stored: unknown | undefined, template: unknown) =>
    recordingDb((query) => {
      const sql = text(query)
      if (sql.startsWith("select valores_campo.valor_campo::text as value")) return stored === undefined ? [] : [{ value: JSON.stringify(stored) }]
      if (sql.startsWith("select definiciones_campo.contenido_definicion_campo::text as content")) return [{ content: JSON.stringify(template) }]
      return []
    })

  it("shows the «Ninguno» of the template while the teacher has not written their own corequisites", async () => {
    expect(await teacherFieldText(cardDb(undefined, NINGUNO).db, SYLLABUS, COREQUISITES_FIELD)).toBe("Ninguno")
    expect(await teacherFieldText(cardDb({ ...EMPTY, attrs: { teacherDefault: true } }, NINGUNO).db, SYLLABUS, COREQUISITES_FIELD)).toBe("Ninguno")
    expect(await teacherFieldText(cardDb(EMPTY, NINGUNO).db, SYLLABUS, COREQUISITES_FIELD)).toBe("Ninguno")
  })

  it("shows what the teacher wrote, and an empty template still gives no text", async () => {
    expect(await teacherFieldText(cardDb(paragraphs("MAT-201"), NINGUNO).db, SYLLABUS, COREQUISITES_FIELD)).toBe("MAT-201")
    expect(await teacherFieldText(cardDb(undefined, EMPTY).db, SYLLABUS, FORMATION_FIELD)).toBeNull()
    expect(await teacherFieldText(cardDb(EMPTY, EMPTY).db, SYLLABUS, FORMATION_FIELD)).toBe("")
  })
})
