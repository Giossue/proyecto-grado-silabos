// @vitest-environment node
import { readFileSync } from "node:fs"
import path from "node:path"
import { beforeEach, describe, expect, it } from "vitest"
import golden from "../http/__fixtures__/laravel-golden.json"
import { fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import { canonicalJson } from "../documents/canonicalJson"
import { officialDefinition, officialSections } from "./officialTemplate"
import type { PhpArray } from "../http/input"
import { record, type PhpRecord } from "./phpValues"
import { templateBlockCode, templateBlockCodeOf } from "./templateBlockCode"
import { designTemplateTableOf } from "./templateBuilder"
import { contentForField, DraftRequest, fieldDocument, prepareDraft } from "./templateDraft"
import { templateDraftImpactOf } from "./templateDrafts"
import type { SyllabusTemplate } from "./templatePresentation"
import type { RehearsalStore } from "./templateRehearsal"
import { normalizeFieldDocument } from "./templateRuntime"
import { fakeTemplateStore, goldenTemplate, TEMPLATE_ID, type FakeTemplateWorld } from "./testing"

const exported = JSON.parse(readFileSync(path.join(__dirname, "officialTemplate.json"), "utf8")) as PhpRecord
const SECTION_KEYS = (exported.secciones as PhpRecord[]).map((section) => String(section.clave))
const TABLE_KINDS = Object.keys(record(exported.tablas))

function officialTemplate(): SyllabusTemplate {
  const definition = officialDefinition()
  return {
    id: TEMPLATE_ID,
    modifiedAt: null,
    definition,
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
        fields: [{
          id: `field-${s}-${f}`,
          blockId: `block-${s}-${f}`,
          key: field.key,
          label: field.label ?? field.key,
          responsible: field.responsible,
          content: contentForField(field.responsible, normalizeFieldDocument(fieldDocument(field.content), definition)),
        }],
      })),
    })),
  }
}

function draftOf(template: SyllabusTemplate): PhpRecord {
  const teacher = new Set((template.definition.teacher_fields as string[] | undefined) ?? [])
  const conditions = record(template.definition.field_conditions ?? {})
  const unlabeled = new Set((template.definition.hidden_labels as string[] | undefined) ?? [])
  const help = record(template.definition.field_help ?? {})
  const sections = template.sections.map((section) => ({
    key: section.key,
    title: section.title,
    orientation: section.orientation,
    fields: section.blocks.flatMap((block) => block.fields.map((field) => ({
      key: field.key,
      label: field.label,
      quien_llena: field.responsible,
      content: field.content,
      ...(field.key in conditions ? { show_if: conditions[field.key] } : {}),
      ...(unlabeled.has(field.key) ? { label_in_document: false } : {}),
      ...(field.key in help ? { help: help[field.key] } : {}),
    }))),
  }))
  return { version: 1, sections, teacher_fields: sections.flatMap((section) => section.fields).map((field) => field.key).filter((key) => teacher.has(key)) }
}

const asJson = (value: unknown): PhpRecord => JSON.parse(JSON.stringify(value)) as PhpRecord
const asInput = (value: unknown): PhpArray => JSON.parse(JSON.stringify(value)) as PhpArray

async function call(input: PhpRecord, template = officialTemplate()): Promise<{ status: number; body: PhpRecord }> {
  const response = await templateBlockCodeOf(asInput(input), template)
  return { status: response.status, body: JSON.parse(await response.text()) as PhpRecord }
}

async function codeOf(part: PhpRecord, template = officialTemplate()): Promise<PhpRecord> {
  const { status, body } = await call({ block_draft: draftOf(template), ...part }, template)
  expect(status).toBe(200)
  return body
}

describe("templateBlockCodeOf: the code of one block", () => {
  it("writes a table exactly as «Plantilla como JSON» exports it", async () => {
    const { code, catalog } = await codeOf({ table: "unidades" })
    expect(code).toEqual(record(exported.tablas).unidades)
    expect(catalog).toEqual({ colores: exported.colores, estilos: exported.estilos })
  })

  it("writes a section with its fields exactly as «Plantilla como JSON» exports it", async () => {
    for (const [index, key] of SECTION_KEYS.entries()) {
      const { code } = await codeOf({ section: key })
      expect(code).toEqual((exported.secciones as PhpRecord[])[index])
    }
  })

  it("writes the block as it is in the draft, not as it is saved", async () => {
    const template = officialTemplate()
    const draft = draftOf(template)
    const units = asJson(template.definition.blocks.unidades)
    const changed = { unidades: { ...units, label: "Unidades del borrador" } }
    const { status, body } = await call({ block_draft: { ...draft, block_code: changed }, table: "unidades" }, template)
    expect([status, body.errors]).toEqual([200, undefined])
    expect(record(body.code).titulo).toBe("Unidades del borrador")
    const guarded = await call({ block_draft: { ...draft, block_changes: changed }, table: "unidades" }, template)
    expect(JSON.stringify(guarded.body.errors)).toContain("no se puede cambiar desde el editor")
  })

  it("saves code tables of the draft through the full block validation, without the editor guard", async () => {
    const template = officialTemplate()
    const units = asJson(template.definition.blocks.unidades)
    const draft = new DraftRequest(prepareDraft(asJson({ ...draftOf(template), block_code: { unidades: { ...units, label: "Unidades del borrador" } } })), template.definition)
    expect(await draft.errors()).toEqual({})
    expect(record(draft.definition().blocks.unidades).label).toBe("Unidades del borrador")
    const broken = new DraftRequest(prepareDraft(asJson({ ...draftOf(template), block_code: { unidades: { ...units, value: { unidades: { type: "nada" } } } } })), template.definition)
    expect(Object.keys(await broken.errors())).toEqual(["definition"])
  })

  it.each(TABLE_KINDS)("applies the unchanged «%s» table without changing it", async (kind) => {
    const template = officialTemplate()
    const { code, catalog } = await codeOf({ table: kind }, template)
    const { status, body } = await call({ block_draft: draftOf(template), table: kind, block_source: code, block_catalog: catalog }, template)
    expect(status).toBe(200)
    const table = record(body.table)
    expect(table.changed).toBe(false)
    expect(table.kind).toBe(kind)
    expect(canonicalJson(table.definition)).toBe(canonicalJson(asJson(template.definition.blocks[kind])))
  })

  it.each(SECTION_KEYS)("applies the unchanged «%s» section without changing it", async (key) => {
    const template = officialTemplate()
    const { code, catalog } = await codeOf({ section: key }, template)
    const { status, body } = await call({ block_draft: draftOf(template), section: key, block_source: code, block_catalog: catalog }, template)
    expect(status).toBe(200)
    const section = record(body.section)
    expect(section.changed).toBe(false)
    const saved = template.sections.find((item) => item.key === key)!
    expect(section.key).toBe(key)
    expect((section.fields as PhpRecord[]).map((field) => canonicalJson(field.content))).toEqual(saved.blocks.map((block) => canonicalJson(asJson(block.fields[0]!.content))))
  })

  it("applies an edited «unidades» table, which the visual designer cannot open", async () => {
    const template = officialTemplate()
    const { code, catalog } = await codeOf({ table: "unidades" }, template)
    const edited = structuredClone(code)
    const units = record(record(record(edited).campos).unidades)
    record(record(units.campos).nombre).titulo = "Unidad de estudio"
    const { status, body } = await call({ block_draft: draftOf(template), table: "unidades", block_source: edited, block_catalog: catalog }, template)
    expect(status).toBe(200)
    const table = record(body.table)
    expect(table.changed).toBe(true)
    expect(JSON.stringify(table.definition)).toContain("Unidad de estudio")
    expect(Object.keys(record(table.fields))).toEqual(["unidades"])
  })

  it.each(["identificacion", "evaluacion", "contribucion_perfil"])("applies an edited «%s» table through the full block validation", async (kind) => {
    const template = officialTemplate()
    const { code, catalog } = await codeOf({ table: kind }, template)
    const edited = { ...record(code), titulo: `Tabla ${kind} editada` }
    const { status, body } = await call({ block_draft: draftOf(template), table: kind, block_source: edited, block_catalog: catalog }, template)
    expect(status).toBe(200)
    expect(record(record(body.table).definition).label).toBe(`Tabla ${kind} editada`)
  })

  it("refuses an invalid table with its Spanish path and changes nothing", async () => {
    const template = officialTemplate()
    const { code, catalog } = await codeOf({ table: "unidades" }, template)
    const units = record(record(record(code).campos).unidades)
    record(record(units.campos).nombre).tipo = "nada"
    const { status, body } = await call({ block_draft: draftOf(template), table: "unidades", block_source: code, block_catalog: catalog }, template)
    expect(status).toBe(422)
    const errors = record(body.errors)
    expect(Object.keys(errors).length).toBeGreaterThan(0)
    expect(JSON.stringify(errors)).toContain("tablas.unidades")
    expect(JSON.stringify(errors)).not.toContain("blocks.unidades")
  })

  it("applies an edited section and refuses an invalid one with its Spanish path", async () => {
    const template = officialTemplate()
    const key = SECTION_KEYS[0]!
    const { code, catalog } = await codeOf({ section: key }, template)
    const renamed = { ...record(code), titulo: "Identificación de la asignatura" }
    const ok = await call({ block_draft: draftOf(template), section: key, block_source: renamed, block_catalog: catalog }, template)
    expect(ok.status).toBe(200)
    expect([record(ok.body.section).title, record(ok.body.section).changed]).toEqual(["Identificación de la asignatura", true])

    const broken = { ...record(code), orientacion: "diagonal" }
    const bad = await call({ block_draft: draftOf(template), section: key, block_source: broken, block_catalog: catalog }, template)
    expect(bad.status).toBe(422)
    expect(Object.keys(record(bad.body.errors))).toContain("secciones.0.orientacion")
  })

  it("asks which block when the request names none or one that is not in the draft", async () => {
    const template = officialTemplate()
    expect((await call({ block_draft: draftOf(template) }, template)).status).toBe(422)
    const missing = await call({ block_draft: draftOf(template), table: "no_existe" }, template)
    expect([missing.status, Object.keys(record(missing.body.errors))]).toEqual([422, ["table"]])
  })
})

describe("the guards that stay", () => {
  it("keeps the visual table designer away from «unidades»", async () => {
    const response = await designTemplateTableOf(
      asInput({ kind: "unidades", new: false, label: "Unidades", list: "unidades", item: "unidad", min: 1, max: 4, initial: 1, band: null, columns: [{ title: "Tema", type: "text", max_length: 200, multiline: false, width: null, required: true }] }),
      officialTemplate(),
    )
    expect(response.status).toBe(422)
    expect(await response.text()).toContain("no se puede cambiar desde el editor")
  })
})

describe("draft/impact with the whole template in Spanish", () => {
  it("answers its errors with Spanish paths", async () => {
    const broken = structuredClone(exported)
    ;(broken.secciones as PhpRecord[])[0]!.orientacion = "diagonal"
    const response = await templateDraftImpactOf(asInput(broken), officialTemplate(), {} as RehearsalStore)
    expect(response.status).toBe(422)
    const errors = record((JSON.parse(await response.text()) as PhpRecord).errors)
    expect(Object.keys(errors)).toContain("secciones.0.orientacion")
  })
})

describe("POST admin/template/{template}/draft/block", () => {
  const cookie = `${golden.cookieName}=${encodeURIComponent(sessionCookie(golden.sessionId))}`
  let world: FakeWorld
  let templates: FakeTemplateWorld

  beforeEach(() => {
    world = {
      sessions: new Map([[golden.sessionId, { payload: sessionPayload(loggedInAttributes()), lastActivity: NOW - 60 }]]),
      users: [makeUser()],
      assignments: [makeAssignment({ role: "administrador" })],
    }
    templates = { template: goldenTemplate(), values: [] }
  })

  const post = (body: unknown) =>
    templateBlockCode(
      new Request(`http://localhost:3000/api/v1/admin/template/${TEMPLATE_ID}/draft/block`, {
        method: "POST",
        headers: { accept: "application/json", "content-type": "application/json", referer: "http://localhost:3000/administracion/plantilla", cookie, "x-csrf-token": golden.csrfToken },
        body: JSON.stringify(body),
      }),
      TEMPLATE_ID,
      { bridge: fakeDeps(world), store: fakeTemplateStore(templates) },
    )

  const read = async (body: unknown): Promise<{ status: number; body: PhpRecord }> => {
    const response = await post(body)
    return { status: response.status, body: JSON.parse(await response.text()) as PhpRecord }
  }
  const sectionAt = (key: string): PhpRecord => (exported.secciones as PhpRecord[]).find((section) => section.clave === key)!

  it("keeps every space of the template text: «etica» shows as exported and applies unchanged", async () => {
    templates.template = officialTemplate()
    const draft = draftOf(templates.template)
    const shown = await read({ block_draft: draft, section: "etica" })
    expect(shown.status).toBe(200)
    expect(shown.body.code).toEqual(sectionAt("etica"))
    expect(JSON.stringify(shown.body.code)).toContain('" en las clases virtuales')

    const applied = await read({ block_draft: draft, section: "etica", block_source: shown.body.code, block_catalog: shown.body.catalog })
    expect(applied.status).toBe(200)
    const section = record(applied.body.section)
    expect(section.changed).toBe(false)
    const saved = templates.template.sections.find((item) => item.key === "etica")!
    expect((section.fields as PhpRecord[]).map((field) => canonicalJson(field.content))).toEqual(saved.blocks.map((block) => canonicalJson(asJson(block.fields[0]!.content))))
  })

  it("a title change in «Código» changes only the title", async () => {
    templates.template = officialTemplate()
    const draft = draftOf(templates.template)
    for (const key of ["etica", "identificacion"]) {
      const shown = await read({ block_draft: draft, section: key })
      const applied = await read({ block_draft: draft, section: key, block_source: { ...record(shown.body.code), titulo: "Título nuevo" }, block_catalog: shown.body.catalog })
      const section = record(applied.body.section)
      const saved = templates.template.sections.find((item) => item.key === key)!
      expect([applied.status, section.title, section.changed]).toEqual([200, "Título nuevo", true])
      expect((section.fields as PhpRecord[]).map((field) => canonicalJson(field.content))).toEqual(saved.blocks.map((block) => canonicalJson(asJson(block.fields[0]!.content))))
    }
  })

  it("keeps the spaces of a table design: «identificacion» shows as exported and applies unchanged", async () => {
    templates.template = officialTemplate()
    const draft = draftOf(templates.template)
    const shown = await read({ block_draft: draft, table: "identificacion" })
    expect(shown.body.code).toEqual(record(exported.tablas).identificacion)
    expect(JSON.stringify(shown.body.code)).toContain('"FACULTAD: "')
    const applied = await read({ block_draft: draft, table: "identificacion", block_source: shown.body.code, block_catalog: shown.body.catalog })
    expect([applied.status, record(applied.body.table).changed]).toEqual([200, false])
  })

  it("gives the administrator the code of a table of the draft", async () => {
    const response = await post({ block_draft: draftOf(templates.template!), table: "bibliografia" })
    expect(response.status).toBe(200)
    expect(record((JSON.parse(await response.text()) as PhpRecord).code).titulo).toBe("Bibliografía")
  })

  it("only lets the administrator read or apply block code", async () => {
    world.assignments = [makeAssignment({ role: "docente" })]
    const response = await post({ block_draft: draftOf(templates.template!), table: "bibliografia" })
    expect(response.status).toBe(403)
  })
})
