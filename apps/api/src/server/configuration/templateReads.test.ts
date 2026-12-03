// @vitest-environment node
import { officialDefinition } from "./officialTemplate"
import { beforeEach, describe, expect, it } from "vitest"
import golden from "../http/__fixtures__/laravel-golden.json"
import { apiRequest, fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import { IDENTIFICATION_SAMPLE, syllabusSectionPayload, teacherTemplate, type TemplateSection } from "./templatePresentation"
import { markTeacherChoice } from "./teacherText"
import { fakeTemplateStore, goldenSample, goldenTemplate, goldenFields, TEMPLATE_ID, type FakeTemplateWorld } from "./testing"
import { exportTemplateJson, teacherPreview, templateExport, type TemplateReadDeps } from "./templateReads"
import { documentLines } from "./documentHtml"
import { decodeElements } from "./templateNotation"
import { initialValue, normalizeBlock } from "./templateRuntime"
import { record, type PhpRecord } from "./phpValues"
import templateGolden from "./__fixtures__/template-golden.json"
import { defineBlock } from "./blockDefinition"
import { DraftRequest, prepareDraft, toRuntime } from "./templateDraft"
import { defineAnyBlock } from "./templateShortForm"
import { templateInSpanish } from "./templateSpanish"

const MISSING_RECORD = JSON.stringify({ message: "No se encontró el registro." })

const SESSION_ID = golden.sessionId
const cookie = `${golden.cookieName}=${encodeURIComponent(sessionCookie(SESSION_ID))}`
const FORBIDDEN = '{"message":"No tiene permiso para hacer esto."}'

let world: FakeWorld
let templates: FakeTemplateWorld

const deps = (): TemplateReadDeps => ({ bridge: fakeDeps(world), store: fakeTemplateStore(templates) })

const preview = (id = TEMPLATE_ID, withCookie = true) =>
  teacherPreview(apiRequest(`/api/v1/admin/template/${id}/teacher-preview`, withCookie ? { cookie } : {}), id, deps())

async function read(response: Response): Promise<{ status: number; text: string }> {
  return { status: response.status, text: await response.text() }
}

function asRole(role: string, careerId: string | null = null) {
  world.assignments = [makeAssignment({ role, careerId })]
}

function expectedPreview(): string {
  const template = goldenTemplate()
  const sections = template.sections.map((section) => {
    const fields = section.blocks.flatMap((block) =>
      block.fields.map((field) => {
        const source = goldenFields.find((candidate) => candidate.key === field.key)!
        const career = field.responsible !== "institucional"
        return (
          `{"id":"${field.id}","key":"${field.key}","label":${JSON.stringify(field.label)},"quien_llena":"${field.responsible}",` +
          (career ? `"template":${source.expected.template},` : "") +
          `"teacher_editable":${career},"required":${career},"value":${source.expected.normalized},"document":${source.expected.resolved}}`
        )
      }),
    )
    return `{"id":"${section.id}","key":"${section.key}","title":${JSON.stringify(section.title)},"orientation":"portrait","fields":[${fields.join(",")}]}`
  })
  return `{"sections":[${sections.join(",")}]}`
}

beforeEach(() => {
  world = {
    sessions: new Map([[SESSION_ID, { payload: sessionPayload(loggedInAttributes()), lastActivity: NOW - 60 }]]),
    users: [makeUser()],
    assignments: [],
  }
  asRole("administrador")
  templates = { template: goldenTemplate(), values: [] }
})

describe("GET admin/template/{template}/teacher-preview", () => {
  it("uses the same sample identification card as Laravel, plus the malla of the subject", () => {
    const { curriculum, ...laravel } = IDENTIFICATION_SAMPLE
    expect(laravel).toEqual(goldenSample)
    expect(curriculum).toBe("Malla 2022")
  })

  it("shows the administrator the teacher form with the initial content and the sample identification", async () => {
    const response = await read(await preview())

    expect(response.status).toBe(200)
    expect(JSON.parse(response.text)).toEqual(JSON.parse(expectedPreview()))
  })

  it("is reserved to the Administrator role", async () => {
    asRole("coordinador", "01a1c5bc-79ca-7331-8f0f-66d63f61c699")
    expect(await read(await preview())).toEqual({ status: 403, text: FORBIDDEN })
    asRole("docente", "c-1")
    expect(await read(await preview())).toEqual({ status: 403, text: FORBIDDEN })
  })

  it("without a session answers 401", async () => {
    expect(await read(await preview(TEMPLATE_ID, false))).toEqual({ status: 401, text: '{"message":"Unauthenticated."}' })
  })

  it("answers Laravel's model 404 for an unknown template or a malformed id and previews a stored template without definition with the official one", async () => {
    expect(await read(await preview("01a1c5ba-10b4-7129-925f-000000000000"))).toEqual({ status: 404, text: MISSING_RECORD })
    expect(await read(await preview("plantilla"))).toEqual({ status: 404, text: MISSING_RECORD })
    templates.template = { ...goldenTemplate(), definition: officialDefinition() }
    expect((await preview()).status).toBe(200)
  })
})

describe("GET admin/template/{template}/json", () => {
  const exportJson = (id = TEMPLATE_ID, headers: Record<string, string> = {}) =>
    exportTemplateJson(apiRequest(`/api/v1/admin/template/${id}/json`, { cookie, headers }), id, deps())

  it("renders field contents and block layouts as the same HTML lines as Laravel", () => {
    for (const field of goldenFields) expect(JSON.parse(JSON.stringify(documentLines(field.content)))).toEqual(JSON.parse(field.lines))
    for (const [kind, lines] of Object.entries(templateGolden.block_lines)) {
      const layout = (templateGolden.definition.blocks as Record<string, { layout: unknown }>)[kind].layout
      expect(JSON.parse(JSON.stringify(documentLines({ type: "doc", content: layout })))).toEqual(JSON.parse(lines))
    }
  })

  it("exports the template as the importable JSON with the schema of the requested host", async () => {
    const definition = templateGolden.definition as Record<string, unknown>
    const blocks = Object.entries(definition.blocks as Record<string, Record<string, unknown>>)
      .map(([kind, block]) => {
        const parts = [`"label":${JSON.stringify(block.label)}`]
        for (const part of ["props", "value", "rules"]) {
          const value = block[part]
          if (!(Array.isArray(value) && value.length === 0)) parts.push(`"${part}":${JSON.stringify(value)}`)
        }
        if (block.catalog !== undefined) parts.push(`"catalog":${JSON.stringify(block.catalog)}`)
        parts.push(`"layout":${(templateGolden.block_lines as Record<string, string>)[kind]}`)
        return `"${kind}":{${parts.join(",")}}`
      })
      .join(",")
    const presets = (definition.presets as { key: string; label: string; field: string }[]).map((preset) => ({ key: preset.key, label: preset.label, field: preset.field }))
    const sections = goldenTemplate()
      .sections.map((section) => {
        const fields = section.blocks
          .flatMap((block) => block.fields)
          .map((field) => {
            const source = goldenFields.find((candidate) => candidate.key === field.key)!
            return `{"key":"${field.key}","label":${JSON.stringify(field.label)},"quien_llena":"${field.responsible}","content":${source.lines}}`
          })
        return `{"key":"${section.key}","title":${JSON.stringify(section.title)},"orientation":"portrait","fields":[${fields.join(",")}]}`
      })
      .join(",")
    const expected =
      `{"$schema":"https://silabos.ueb.edu.ec/plantilla.schema.json","response_policy":"protected",` +
      `"document":${JSON.stringify(definition.document)},"variables":${JSON.stringify(definition.variables)},"blocks":{${blocks}},` +
      `"required_sections":${JSON.stringify(definition.required_sections)},"library_sections":${JSON.stringify(definition.library_sections)},"teacher_fields":[],` +
      `"presets":${JSON.stringify(presets)},"sections":[${sections}]}`

    const response = await read(await exportJson(TEMPLATE_ID, { host: "silabos.ueb.edu.ec", "x-forwarded-proto": "https" }))

    expect(response.status).toBe(200)
    const body = JSON.parse(response.text) as Record<string, unknown>
    const wanted = JSON.parse(expected) as Record<string, unknown>
    expect(Object.keys(body).filter((key) => key !== "colores" && key !== "estilos")).toEqual(["$schema", "politica_respuestas", "documento", "variables", "tablas", "secciones_obligatorias", "secciones_biblioteca", "campos_docente", "contenidos_predefinidos", "secciones"])
    const colorNames = body.colores as Record<string, string>
    const withoutText = (payload: Record<string, unknown>) => ({
      ...payload,
      colores: undefined,
      estilos: undefined,
      tablas: null,
      secciones: (payload.secciones as Record<string, unknown>[]).map((section) => ({ ...section, campos: (section.campos as Record<string, unknown>[]).map((field) => ({ ...field, contenido: null })) })),
    })
    const documento = body.documento as { colores: Record<string, string | null> }
    const hexColors = Object.fromEntries(Object.entries(documento.colores).map(([key, name]) => [key, name === null ? null : colorNames[name]]))
    expect(withoutText({ ...body, documento: { ...documento, colores: hexColors } })).toEqual(withoutText(templateInSpanish(wanted)))
    const asImported = (payload: Record<string, unknown>) => new DraftRequest(prepareDraft(toRuntime(payload) as Record<string, unknown>), goldenTemplate().definition).definition()
    expect(asImported(wanted)).toEqual(asImported(body))
    expect(asImported({ ...wanted, blocks: body.tablas, colores: body.colores, estilos: body.estilos })).toEqual(asImported(body))
    const variables = Object.keys(definition.variables as Record<string, unknown>)
    const exported = body.tablas as Record<string, Record<string, unknown>>
    const resolved = prepareDraft(toRuntime(body) as Record<string, unknown>).blocks as Record<string, unknown>
    expect(Object.keys(exported)).toEqual(Object.keys(wanted.blocks as Record<string, unknown>))
    for (const [kind, full] of Object.entries(wanted.blocks as Record<string, unknown>)) {
      expect(exported[kind]).toHaveProperty("titulo")
      expect(defineAnyBlock(kind, resolved[kind], variables)).toEqual(defineBlock(kind, toRuntime(full), variables))
    }
  })

  it("is reserved to the Administrator role and leaves unknown templates to Laravel", async () => {
    asRole("coordinador", "01a1c5bc-79ca-7331-8f0f-66d63f61c699")
    expect(await read(await exportJson())).toEqual({ status: 403, text: FORBIDDEN })
    asRole("administrador")
    expect(await read(await exportJson("01a1c5ba-10b4-7129-925f-000000000000"))).toEqual({ status: 404, text: MISSING_RECORD })
  })
})

describe("tablas vacías en el JSON de la plantilla", () => {
  const definition = officialDefinition()
  const block = record(definition.blocks.unidades)
  const untouched = (): PhpRecord => structuredClone(initialValue(block.value, {}))

  const exportedElement = (value: unknown): PhpRecord => {
    const template = goldenTemplate()
    const field = template.sections[0]!.blocks[0]!.fields[0]!
    field.content = { type: "doc", content: [{ type: "documentBlock", attrs: { kind: "unidades", props: [], value } }] }
    const json = templateExport(apiRequest("/api/v1/admin/template/x/json", { cookie }), template, definition) as unknown as { secciones: { campos: { contenido: PhpRecord[] }[] }[] }
    return json.secciones[0]!.campos[0]!.contenido[0]!
  }

  const reimported = (element: PhpRecord): unknown => normalizeBlock("unidades", block, decodeElements([JSON.parse(JSON.stringify(element))], "contenido")[0]!.attrs)

  const original = (value: unknown): unknown => normalizeBlock("unidades", block, { kind: "unidades", props: [], value })

  it("no escribe las celdas vacías cuando al importarlo quedan las mismas", () => {
    const element = exportedElement(untouched())
    expect(element).toEqual({ tipo: "tabla_definida", tabla: "unidades" })
    expect(reimported(element)).toEqual(original(untouched()))
  })

  it("conserva lo que alguna celda tenga escrito", () => {
    const value = untouched()
    ;(value.unidades as PhpRecord[])[0]!.nombre = "Unidad de prueba"
    const element = exportedElement(value)
    expect(JSON.stringify(element.datos)).toContain("Unidad de prueba")
    expect(reimported(element)).toEqual(original(value))
  })

  it("conserva las filas aunque estén vacías si no son las que tiene al empezar", () => {
    const value = untouched()
    ;(value.unidades as PhpRecord[]).push(structuredClone((value.unidades as PhpRecord[])[0]!))
    const element = exportedElement(value)
    expect((element.datos as PhpRecord).unidades).toHaveLength((value.unidades as PhpRecord[]).length)
    expect(reimported(element)).toEqual(original(value))
  })
})


describe("ayuda de un texto libre en «Ver como docente»", () => {
  const HELP = "Describa la asignatura en un párrafo"
  const freeText = (attrs: PhpRecord = {}): PhpRecord => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { kind: "texto", options: [], value: "", help: HELP, ...attrs } }] }] })
  const withField = (key: string, content: PhpRecord, fieldHelp: Record<string, string> | null = null) => {
    const template = goldenTemplate()
    for (const section of template.sections) for (const block of section.blocks) for (const field of block.fields) if (field.key === key) field.content = content
    templates.template = fieldHelp === null ? template : { ...template, definition: { ...template.definition, field_help: fieldHelp } }
  }
  const previewed = async (key: string): Promise<PhpRecord> => {
    const body = JSON.parse((await read(await preview())).text) as { sections: { fields: PhpRecord[] }[] }
    return body.sections.flatMap((section) => section.fields).find((field) => field.key === key)!
  }

  it("muestra al docente la ayuda que el asistente puso en el texto libre de un campo", async () => {
    withField("descripcion", freeText())

    const field = await previewed("descripcion")

    expect(field.help).toBe(HELP)
    expect(field.teacher_editable).toBe(true)
  })

  it("deja la ayuda del campo cuando la plantilla tiene una", async () => {
    withField("descripcion", freeText(), { descripcion: "Ayuda del campo." })

    expect((await previewed("descripcion")).help).toBe("Ayuda del campo.")
  })

  it("no repite como ayuda del campo la de una respuesta que el docente ve en el formulario", async () => {
    withField("descripcion", freeText({ required: false }))

    expect(await previewed("descripcion")).not.toHaveProperty("help")
  })
})

describe("ayuda de un texto libre en el formulario del docente", () => {
  const HELP = "Describa la asignatura en un párrafo"
  const space = (attrs: PhpRecord = {}): PhpRecord => ({ type: "response", attrs: { kind: "texto", options: [], value: "", help: HELP, ...attrs } })
  const doc = (...inlines: PhpRecord[]): PhpRecord => ({ type: "doc", content: [{ type: "paragraph", attrs: { textAlign: "left" }, content: inlines }] })
  const text = (value: string): PhpRecord => ({ type: "text", text: value })
  const field = (content: PhpRecord, responsible = "carrera") => ({ id: "f", blockId: "b", key: "descripcion", label: "Descripción", responsible, content })
  const shown = (content: PhpRecord, copy: PhpRecord | null, { responsible = "carrera", teacherOnly = false } = {}): PhpRecord => {
    const definition = teacherOnly ? { ...goldenTemplate().definition, teacher_fields: ["descripcion"] } : goldenTemplate().definition
    const section: TemplateSection = { id: "s", key: "s", title: "S", orientation: "portrait", position: 1, blocks: [{ id: "b", key: "descripcion", title: "Descripción", position: 1, fields: [field(content, responsible)] }] }
    const templates: Record<string, unknown> = copy === null ? {} : { f: copy }
    return (syllabusSectionPayload(section, () => copy ?? content, {}, definition, templates).fields as PhpRecord[])[0]!
  }

  it("no da la ayuda al campo cuando el texto de Coordinación deja el espacio a la vista", () => {
    const form = shown(doc(space()), doc(text("Antes "), space()))

    expect(form).not.toHaveProperty("help")
    expect(JSON.stringify(form.template)).toContain(HELP)
    expect(JSON.stringify(form.value)).toContain(HELP)
  })

  it("no da la ayuda al campo cuando el espacio de Coordinación ya tiene respuesta y el docente edita el texto", () => {
    const form = shown(doc(space()), markTeacherChoice(doc(space({ value: "Texto de Coordinación" })), null))

    expect(form.teacher_edits).toBe(true)
    expect(form).not.toHaveProperty("help")
    expect(JSON.stringify(form.value)).toContain(HELP)
  })

  it("no da la ayuda al campo cuando nadie lo llena y el espacio sigue en el texto fijo", () => {
    const form = shown(doc(space()), null, { responsible: "institucional" })

    expect(form).not.toHaveProperty("help")
    expect(JSON.stringify(form.value)).toContain(HELP)
  })

  it("da al campo la ayuda del espacio de Coordinación que el docente ve como texto", () => {
    const form = shown(doc(text("Texto de la plantilla")), doc(space()))

    expect(form.help).toBe(HELP)
    expect(JSON.stringify(form.value)).not.toContain("response")
    expect(JSON.stringify(form.template)).not.toContain("response")
  })

  it("da al campo «Solo el docente» la ayuda del espacio que su plantilla ya volvió texto", () => {
    const definition = { ...goldenTemplate().definition, teacher_fields: ["descripcion"] }
    const form = shown(doc(space()), teacherTemplate(field(doc(space())), definition), { teacherOnly: true })

    expect(form.help).toBe(HELP)
    expect(JSON.stringify(form.value)).not.toContain("response")
  })
})
