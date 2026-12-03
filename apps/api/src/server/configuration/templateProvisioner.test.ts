// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest"
import golden from "../http/__fixtures__/laravel-golden.json"
import { fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import { initialAiReadableKeys } from "../ai/readableFields"
import officialJson from "./officialTemplate.json"
import { phpJsonDecode, phpShape, type PhpRecord } from "./phpValues"
import { DraftRequest, prepareDraft, toRuntime, validatedSections } from "./templateDraft"
import { templateExport } from "./templateReads"
import { buildDraftTemplate, jsonbOrder } from "./templateRehearsal"
import { trustedDefinition } from "./templateRuntime"
import { fakeTemplateStore, goldenTemplate, TEMPLATE_ID, type FakeTemplateWorld } from "./testing"
import {
  clearTemplate,
  createTemplate,
  formatTemplate,
  importTemplateJson,
  officialDefinition,
  officialSections,
  type ProvisionDeps,
  type ProvisionTx,
} from "./templateProvisioner"
import type { DocumentSection } from "./templateStructure"

const cookie = `${golden.cookieName}=${encodeURIComponent(sessionCookie(golden.sessionId))}`
const FORBIDDEN = '{"message":"No tiene permiso para hacer esto."}'

let world: FakeWorld
let templates: FakeTemplateWorld
let log: string[]
let exists: boolean
let locked: boolean
let structure: boolean
let documents: DocumentSection[][]
let fields: { templateId: string; blockId: string; responsible: string }[]
let contents: unknown[]
let definitions: unknown[]
let coordination: Map<string, string>[]
let ids: number
let permissions: Set<string>
let created: Set<string>
let storedDefinition: string | null

const tx = (): ProvisionTx => ({
  anyTemplate: async () => (log.push("lock all"), exists),
  lockTemplate: async (id) => (log.push(`lock ${id}`), templates.template?.id === id ? templates.template : null),
  insertTemplate: async (id, definition) => void (log.push(`insert ${id}`), definitions.push(definition), created.add(id)),
  createdHere: (id) => created.has(id),
  aiReadableKeys: async () => new Set(permissions),
  allowAiReading: async (_id, keys) => {
    const live = new Set(documents.at(-1)?.flatMap((section) => section.blocks.map((block) => block.key)))
    keys.filter((key) => live.has(key)).forEach((key) => permissions.add(key))
  },
  hasStructure: async () => structure,
  syncDocument: async (id, sections) => {
    log.push(`sync ${id} ${sections.length}`)
    documents.push(sections)
    if (sections.length === 0) permissions = new Set()
  },
  suffixRetiredSections: async (id) => void log.push(`suffix ${id}`),
  insertField: async (field) => void (fields.push({ templateId: field.templateId, blockId: field.blockId, responsible: field.responsible }), contents.push(field.content)),
  saveDefinition: async (id, definition) => void (log.push(`definition ${id}`), definitions.push(definition)),
  coordinationFields: async () => {
    const current = coordination.shift() ?? new Map()
    log.push(`coordination ${[...current.keys()].join(",")}`)
    return current
  },
  moveSubjectValues: async (from, to) => void log.push(`move ${from} ${to}`),
  liveState: async () => {
    const blocks = templates.template?.sections.flatMap((section) => section.blocks) ?? []
    return { definition: storedDefinition, blocks: blocks.length, fields: blocks.flatMap((block) => block.fields).length }
  },
  rewriteDefinitionText: async (id, definition) => void (log.push(`definition text ${id}`), definitions.push(definition)),
})

function deps(): ProvisionDeps {
  return {
    bridge: fakeDeps(world),
    store: fakeTemplateStore(templates),
    provision: {
      templateLocked: async () => locked,
      transaction: async (work) => {
        log.push("begin")
        const result = await work(tx())
        log.push("commit")
        return result
      },
    },
    newTemplateId: () => "01a2bbbb-0000-7000-8000-000000000001",
    newBlockId: () => `0000000${++ids}-0000-4000-8000-000000000000`.slice(0, 36),
    newFieldId: () => `01a2bbbb-0000-7000-8000-${String(++ids).padStart(12, "0")}`,
  }
}

function send(method: string, path: string, body: unknown = {}): Request {
  return new Request(`http://localhost:3000${path}`, {
    method,
    body: JSON.stringify(body),
    headers: { accept: "application/json", "content-type": "application/json", referer: "http://localhost:3000/plantilla", cookie, "x-csrf-token": golden.csrfToken },
  })
}

async function read(response: Response) {
  return { status: response.status, text: await response.text() }
}

beforeEach(() => {
  world = { sessions: new Map([[golden.sessionId, { payload: sessionPayload(loggedInAttributes()), lastActivity: NOW - 60 }]]), users: [makeUser()], assignments: [makeAssignment({ role: "administrador", careerId: null })] }
  templates = { template: goldenTemplate(), values: [] }
  log = []
  exists = true
  locked = false
  structure = true
  documents = []
  fields = []
  contents = []
  definitions = []
  coordination = []
  ids = 0
  permissions = new Set()
  created = new Set()
  storedDefinition = JSON.stringify(phpShape(templates.template!.definition))
})

describe("official template", () => {
  it("reads the twelve official sections with their contents as documents", () => {
    const sections = officialSections()
    expect(sections.map((section) => section.key)).toEqual(officialJson.secciones.map((section) => section.clave))
    expect(sections.every((section) => section.fields.every((field) => typeof field.content === "object" && !Array.isArray(field.content)))).toBe(true)
    expect(Object.keys(officialDefinition())).toEqual(["response_policy", "document", "variables", "blocks", "required_sections", "library_sections", "presets", "teacher_fields", "hidden_labels", "field_help"])
  })
})

describe("POST /api/v1/admin/template", () => {
  it("creates the empty template once", async () => {
    exists = false
    expect(await read(await createTemplate(send("POST", "/api/v1/admin/template"), deps()))).toEqual({
      status: 201,
      text: '{"message":"Plantilla vacía creada.","template_id":"01a2bbbb-0000-7000-8000-000000000001"}',
    })
    expect(log).toEqual(["begin", "lock all", "insert 01a2bbbb-0000-7000-8000-000000000001", "sync 01a2bbbb-0000-7000-8000-000000000001 0", "commit"])
  })

  it("creates it with the official format", async () => {
    exists = false
    expect((await read(await createTemplate(send("POST", "/api/v1/admin/template", { official: true }), deps()))).text).toBe(
      '{"message":"Plantilla creada con el formato oficial.","template_id":"01a2bbbb-0000-7000-8000-000000000001"}',
    )
    expect(documents.at(-1)?.map((section) => section.key)).toEqual(officialJson.secciones.map((section) => section.clave))
    expect(fields).toHaveLength(officialJson.secciones.reduce((sum, section) => sum + section.campos.length, 0))
  })

  it("refuses a second template, an open process and other roles", async () => {
    expect(await read(await createTemplate(send("POST", "/api/v1/admin/template"), deps()))).toEqual({
      status: 422,
      text: '{"message":"La plantilla institucional ya existe. Edítela en lugar de crear otra.","errors":{"template":["La plantilla institucional ya existe. Edítela en lugar de crear otra."]}}',
    })
    locked = true
    expect(await read(await createTemplate(send("POST", "/api/v1/admin/template"), deps()))).toEqual({ status: 422, text: '{"message":"Proceso activo","errors":{"process":["Proceso activo"]}}' })
    expect(await read(await createTemplate(send("POST", "/api/v1/admin/template", { official: "quizas" }), deps()))).toEqual({
      status: 422,
      text: '{"message":"El campo formato oficial debe ser verdadero o falso.","errors":{"official":["El campo formato oficial debe ser verdadero o falso."]}}',
    })
    world.assignments = [makeAssignment({ role: "coordinador" })]
    expect((await read(await createTemplate(send("POST", "/api/v1/admin/template"), deps()))).text).toBe(FORBIDDEN)
  })
})

describe("POST /api/v1/admin/template/{template}/format and DELETE …/structure", () => {
  it("retires the structure, builds the official one and saves the official definition", async () => {
    expect(await read(await formatTemplate(send("POST", `/api/v1/admin/template/${TEMPLATE_ID}/format`), TEMPLATE_ID, deps()))).toEqual({
      status: 200,
      text: '{"message":"Plantilla restablecida al formato oficial."}',
    })
    expect(log.slice(0, 5)).toEqual(["begin", `lock ${TEMPLATE_ID}`, `sync ${TEMPLATE_ID} 0`, `suffix ${TEMPLATE_ID}`, `sync ${TEMPLATE_ID} 12`])
    expect(log.slice(-2)).toEqual([`definition ${TEMPLATE_ID}`, "commit"])
  })

  it("clears the template only when it has a structure", async () => {
    expect((await read(await clearTemplate(send("DELETE", `/api/v1/admin/template/${TEMPLATE_ID}/structure`), TEMPLATE_ID, deps()))).text).toBe('{"message":"Plantilla vaciada."}')
    expect(log).toEqual(["begin", `lock ${TEMPLATE_ID}`, `sync ${TEMPLATE_ID} 0`, `suffix ${TEMPLATE_ID}`, "commit"])
    structure = false
    log = []
    await clearTemplate(send("DELETE", `/api/v1/admin/template/${TEMPLATE_ID}/structure`), TEMPLATE_ID, deps())
    expect(log).toEqual(["begin", `lock ${TEMPLATE_ID}`, "commit"])
  })

  it("is blocked by an open process and forbidden to other roles", async () => {
    locked = true
    expect((await read(await clearTemplate(send("DELETE", `/api/v1/admin/template/${TEMPLATE_ID}/structure`), TEMPLATE_ID, deps()))).text).toBe('{"message":"Proceso activo","errors":{"process":["Proceso activo"]}}')
    world.assignments = [makeAssignment({ role: "docente" })]
    expect((await read(await formatTemplate(send("POST", `/api/v1/admin/template/${TEMPLATE_ID}/format`), TEMPLATE_ID, deps()))).text).toBe(FORBIDDEN)
    expect(log).toEqual([])
  })
})

describe("PUT /api/v1/admin/template/{template}/json", () => {
  const payload = { version: 2, sections: [{ key: "datos", title: "Datos", fields: [{ key: "resumen", label: "Resumen", quien_llena: "docente", content: "<p>Escriba</p>" }] }] }

  it("replaces the structure and keeps the subject profiles by key", async () => {
    coordination = [new Map([["resumen", "old-field"]]), new Map([["resumen", "new-field"]])]
    expect(await read(await importTemplateJson(send("PUT", `/api/v1/admin/template/${TEMPLATE_ID}/json`, payload), TEMPLATE_ID, deps()))).toEqual({
      status: 200,
      text: '{"message":"Plantilla importada desde el JSON."}',
    })
    expect(log).toEqual(["begin", `lock ${TEMPLATE_ID}`, "coordination resumen", `sync ${TEMPLATE_ID} 0`, `suffix ${TEMPLATE_ID}`, `definition ${TEMPLATE_ID}`, `sync ${TEMPLATE_ID} 1`, "coordination resumen", "move old-field new-field", "commit"])
    expect(fields).toEqual([{ templateId: TEMPLATE_ID, blockId: expect.any(String), responsible: "carrera" }])
  })

  it("validates the JSON before the process lock", async () => {
    locked = true
    const response = await read(await importTemplateJson(send("PUT", `/api/v1/admin/template/${TEMPLATE_ID}/json`, { version: 3, sections: [] }), TEMPLATE_ID, deps()))
    expect(response.status).toBe(422)
    expect(JSON.parse(response.text).errors.version).toEqual(["El valor seleccionado en versión no es válido."])
    expect((await read(await importTemplateJson(send("PUT", `/api/v1/admin/template/${TEMPLATE_ID}/json`, payload), TEMPLATE_ID, deps()))).text).toBe('{"message":"Proceso activo","errors":{"process":["Proceso activo"]}}')
  })

  it("imports a JSON written in Spanish and reports its errors with the Spanish paths", async () => {
    const spanish = { "versión": 2, secciones: [{ clave: "datos", titulo: "Datos", orientacion: "horizontal", campos: [{ clave: "resumen", etiqueta: "Resumen", quien_llena: "carrera", contenido: "<p>Escriba</p>" }] }] }
    const put = async (body: unknown) => read(await importTemplateJson(send("PUT", `/api/v1/admin/template/${TEMPLATE_ID}/json`, body), TEMPLATE_ID, deps()))

    expect(await put(spanish)).toEqual({ status: 200, text: '{"message":"Plantilla importada desde el JSON."}' })
    const withoutVersion = Object.fromEntries(Object.entries(spanish).filter(([key]) => key !== "versión"))
    expect(await put(withoutVersion)).toEqual({ status: 200, text: '{"message":"Plantilla importada desde el JSON."}' })
    expect(documents.at(-1)?.[0]).toMatchObject({ key: "datos", title: "Datos", orientation: "landscape" })

    const wrongVersion = await put({ ...spanish, "versión": 3 })
    expect(wrongVersion.status).toBe(422)
    expect(JSON.parse(wrongVersion.text).errors).toEqual({ "versión": ["El valor seleccionado en versión no es válido."] })

    const saved = documents.length
    const twice = await put({ ...spanish, sections: [] })
    expect(twice.status).toBe(422)
    expect(JSON.parse(twice.text).errors).toEqual({ secciones: ["«secciones» y «sections» son el mismo dato: deje solo uno."] })
    const twiceInside = await put({ ...spanish, secciones: [{ ...spanish.secciones[0], title: "Otro" }] })
    expect(JSON.parse(twiceInside.text).errors).toEqual({ "secciones.0.titulo": ["«titulo» y «title» son el mismo dato: deje solo uno."] })
    expect(documents.length).toBe(saved)

    const badKey = await put({ ...spanish, secciones: [{ ...spanish.secciones[0], clave: "Datos" }] })
    expect(Object.keys(JSON.parse(badKey.text).errors)).toEqual(["secciones.0.clave"])

    const badPaper = await put({ ...spanish, documento: { papel: "a5", titulo: { alineacion: "centro" } } })
    expect(JSON.parse(badPaper.text).errors).toEqual({ definition: ["«documento.papel»: use carta, a4, oficio."] })

    const badAlignment = await put({ ...spanish, documento: { titulo: { alineacion: "arriba" } } })
    expect(JSON.parse(badAlignment.text).errors).toEqual({ definition: ["«documento.titulo.alineacion»: use izquierda, centro, derecha, justificado."] })

    const badVariable = await put({ ...spanish, variables: { carrera: { etiqueta: "Carrera", fuente: "identificacion.inventada" } } })
    expect(JSON.parse(badVariable.text).errors).toEqual({ definition: ["variables.carrera.fuente: use una de las fuentes del sistema (ver el manual técnico)."] })

    const badTable = await put({ ...spanish, tablas: { practicas: { titulo: "Prácticas", campos: { filas: { filas: "ocho", columnas: { tema: "texto" } } }, diseño: ["<p></p>"] } } })
    expect(JSON.parse(badTable.text).errors).toEqual({ definition: ["tablas.practicas.campos.filas.filas: escriba el mínimo y el máximo de filas, por ejemplo «1-8»."] })

    const english = await put({ version: 2, document: { paper: "a5" }, sections: [] })
    expect(JSON.parse(english.text).errors).toEqual({ definition: ["«document.paper»: use letter, a4, legal."] })
  })
})

describe("AI read permissions across template writes", () => {
  const field = (key: string, quien_llena = "carrera") => ({ key, label: key, quien_llena, content: "<p>Escriba</p>" })
  const payload = (keys: string[], extra: Record<string, unknown> = {}) => ({ version: 2, sections: [{ key: "datos", title: "Datos", fields: keys.map((key) => field(key)) }], ...extra })
  const save = async (body: unknown) => read(await importTemplateJson(send("PUT", `/api/v1/admin/template/${TEMPLATE_ID}/json`, body), TEMPLATE_ID, deps()))
  const readable = () => [...permissions].toSorted()

  it("turns on the initial values only when the official template is created for the first time", async () => {
    exists = false
    await createTemplate(send("POST", "/api/v1/admin/template", { official: true }), deps())

    expect(readable()).toEqual(initialAiReadableKeys(officialSections(), officialDefinition()).toSorted())
    expect(readable()).toContain("descripcion")
    for (const off of ["asignatura", "formacion_docente", "indicadores_evaluacion", "firmas"]) expect(readable()).not.toContain(off)
  })

  it("turns nothing on for an empty template", async () => {
    exists = false
    await createTemplate(send("POST", "/api/v1/admin/template"), deps())

    expect(readable()).toEqual([])
  })

  it("keeps the permission of a field that survives a save and drops the one of a removed field", async () => {
    permissions = new Set(["resumen", "retirado"])

    expect((await save(payload(["resumen", "nuevo"]))).status).toBe(200)
    expect(readable()).toEqual(["resumen"])

    await save(payload(["resumen", "nuevo", "retirado"]))
    expect(readable()).toEqual(["resumen"])
  })

  it("does not hand the old permission to a field the editor created with a key that was already saved", async () => {
    permissions = new Set(["resumen", "campo"])

    expect((await save(payload(["resumen", "campo"], { new_fields: ["campo"] }))).status).toBe(200)

    expect(readable()).toEqual(["resumen"])
  })

  it("keeps every permission when the exported JSON is imported again", async () => {
    const kept = templates.template!.sections.flatMap((section) => section.blocks.map((block) => block.key)).slice(0, 3)
    permissions = new Set(kept)
    const exported = templateExport(new Request("http://localhost:3000/"), templates.template!, templates.template!.definition)

    expect((await save(exported)).status).toBe(200)

    expect(readable()).toEqual(kept.toSorted())
  })

  it("restoring the official format keeps the surviving permissions without turning others on", async () => {
    permissions = new Set(["descripcion", "campo_propio"])

    await formatTemplate(send("POST", `/api/v1/admin/template/${TEMPLATE_ID}/format`), TEMPLATE_ID, deps())

    expect(readable()).toEqual(["descripcion"])
  })

  it("emptying the template drops every permission", async () => {
    permissions = new Set(["descripcion", "resumen"])

    await clearTemplate(send("DELETE", `/api/v1/admin/template/${TEMPLATE_ID}/structure`), TEMPLATE_ID, deps())

    expect(readable()).toEqual([])
  })

  it("leaves the permissions alone when the save is rejected", async () => {
    permissions = new Set(["resumen"])

    expect((await save({ version: 3, sections: [] })).status).toBe(422)
    locked = true
    expect((await save(payload(["otro"]))).status).toBe(422)

    expect(readable()).toEqual(["resumen"])
  })
})

function savedGoldenTemplate() {
  const golden = goldenTemplate()
  const input = toRuntime(JSON.parse(JSON.stringify(templateExport(new Request("http://localhost:3000/"), golden, golden.definition)))) as PhpRecord
  const draft = new DraftRequest(prepareDraft(input), golden.definition)
  const written = draft.definition()
  const template = buildDraftTemplate(TEMPLATE_ID, validatedSections(draft.input), written)
  return { template: { ...template, definition: trustedDefinition(phpJsonDecode(JSON.stringify(phpShape(written))) as PhpRecord) }, text: JSON.stringify(phpShape(written)) }
}

describe("saving the template without changes", () => {
  beforeEach(() => {
    const saved = savedGoldenTemplate()
    templates.template = saved.template
    storedDefinition = saved.text
  })

  const save = async (body: unknown) => read(await importTemplateJson(send("PUT", `/api/v1/admin/template/${TEMPLATE_ID}/json`, body), TEMPLATE_ID, deps()))
  const exported = () => templateExport(new Request("http://localhost:3000/"), templates.template!, templates.template!.definition) as Record<string, unknown> & { secciones: { titulo: string }[] }
  const visualDraft = () => ({
    version: 1,
    sections: templates.template!.sections.map((section) => ({
      key: section.key,
      title: section.title,
      orientation: section.orientation,
      fields: section.blocks.flatMap((block) => block.fields.map((field) => ({ key: field.key, label: field.label, quien_llena: field.responsible, content: field.content }))),
    })),
  })
  const readable = () => [...permissions].toSorted()
  const UNCHANGED = { status: 200, text: '{"message":"No había cambios que guardar.","changed":false}' }

  it("writes nothing when the exported JSON is saved again as it is", async () => {
    permissions = new Set(["descripcion"])

    expect(await save(exported())).toEqual(UNCHANGED)

    expect(log).toEqual(["begin", `lock ${TEMPLATE_ID}`, "commit"])
    expect({ documents, fields, definitions }).toEqual({ documents: [], fields: [], definitions: [] })
    expect(readable()).toEqual(["descripcion"])
  })

  it("writes nothing when the visual editor saves the template without touching it", async () => {
    expect(await save(visualDraft())).toEqual(UNCHANGED)

    expect(log).toEqual(["begin", `lock ${TEMPLATE_ID}`, "commit"])
  })

  it("saves as today when only one title changes", async () => {
    const changed = exported()
    changed.secciones[0].titulo = "Otro título"

    expect(await save(changed)).toEqual({ status: 200, text: '{"message":"Plantilla importada desde el JSON."}' })

    expect(log).toContain(`sync ${TEMPLATE_ID} 0`)
    expect(log).toContain(`definition ${TEMPLATE_ID}`)
    expect(documents.at(-1)?.[0].title).toBe("Otro título")
  })

  it("counts it as a change when a field the editor created takes the key of a field the AI could read", async () => {
    permissions = new Set(["descripcion"])

    expect((await save({ ...exported(), new_fields: ["descripcion"] })).text).toBe('{"message":"Plantilla importada desde el JSON."}')

    expect(readable()).toEqual([])
  })

  it("only rewrites the definition text, without rebuilding anything, when the keys came in another order", async () => {
    storedDefinition = JSON.stringify(jsonbOrder(JSON.parse(storedDefinition!)))

    expect(await save(exported())).toEqual(UNCHANGED)

    expect(log).toEqual(["begin", `lock ${TEMPLATE_ID}`, `definition text ${TEMPLATE_ID}`, "commit"])
    expect(JSON.stringify(phpShape(definitions[0]))).toBe(savedGoldenTemplate().text)
  })
})


describe("variables and presets edited in the visual editor", () => {
  beforeEach(() => {
    const saved = savedGoldenTemplate()
    templates.template = saved.template
    storedDefinition = saved.text
  })

  type Variables = Record<string, Record<string, string>>
  type Field = { key: string; label: string; quien_llena: string; content: Record<string, unknown> }
  const save = async (body: unknown) => read(await importTemplateJson(send("PUT", `/api/v1/admin/template/${TEMPLATE_ID}/json`, body), TEMPLATE_ID, deps()))
  const exported = () => templateExport(new Request("http://localhost:3000/"), templates.template!, templates.template!.definition) as Record<string, unknown>
  const variables = (): Variables => structuredClone(exported().variables as Variables)
  const presets = () => (exported().contenidos_predefinidos as { clave: string; etiqueta: string; campo: string }[]).map((preset) => ({ key: preset.clave, label: preset.etiqueta, field: preset.campo }))
  const visualDraft = (extra: Record<string, unknown> = {}) => ({
    version: 1,
    sections: templates.template!.sections.map((section) => ({
      key: section.key,
      title: section.title,
      orientation: section.orientation,
      fields: section.blocks.flatMap((block) => block.fields.map((field): Field => ({ key: field.key, label: field.label ?? "", quien_llena: field.responsible, content: structuredClone(field.content) as Record<string, unknown> }))),
    })),
    ...extra,
  })
  const variableText = (key: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Sede: " }, { type: "variable", attrs: { id: key, label: key } }] }] })
  const withContent = (draft: ReturnType<typeof visualDraft>, key: string, content: Record<string, unknown>) => {
    for (const section of draft.sections) for (const field of section.fields) if (field.key === key) field.content = content
    return draft
  }
  const written = () => definitions.at(-1) as { variables: Variables; presets: { key: string; label: string; field: string; content: unknown }[] }
  const UNCHANGED = { status: 200, text: '{"message":"No había cambios que guardar.","changed":false}' }
  const SAVED = '{"message":"Plantilla importada desde el JSON."}'

  it("saves a new variable and the field that inserts it as an automatic datum", async () => {
    const draft = withContent(visualDraft({ variables: { ...variables(), sede: { etiqueta: "Sede de la carrera", fuente: "identificacion.campus_docente", ejemplo: "Matriz" } } }), "descripcion", variableText("sede"))

    expect((await save(draft)).text).toBe(SAVED)

    expect(written().variables.sede).toEqual({ label: "Sede de la carrera", source: "identification.teacher_campus", sample: "Matriz" })
  })

  it("keeps the key and the field content when only the label of a variable changes", async () => {
    const edited = variables()
    edited.fecha_revision = { ...edited.fecha_revision, etiqueta: "Fecha de la revisión final" }

    expect((await save(visualDraft({ variables: edited }))).text).toBe(SAVED)

    expect(Object.keys(written().variables)).toEqual(Object.keys(templates.template!.definition.variables))
    expect(written().variables.fecha_revision.label).toBe("Fecha de la revisión final")
    expect(written().variables.fecha_revision.source).toBe(templates.template!.definition.variables.fecha_revision.source)
    expect(JSON.stringify(written().presets.find((preset) => preset.key === "firmas")!.content)).toContain('"id":"fecha_revision"')
  })

  it("refuses to delete a variable that a table, a field or a preset still uses and says where", async () => {
    const withoutTable = variables()
    delete withoutTable.nombre_facultad
    const table = await save(visualDraft({ variables: withoutTable }))
    expect(table.status).toBe(422)
    expect(table.text).toContain("no se puede borrar: se usa en la tabla «Identificación institucional»")

    const withoutField = variables()
    delete withoutField.fecha_revision
    const field = await save(visualDraft({ variables: withoutField }))
    expect(field.status).toBe(422)
    expect(field.text).toContain("el campo «Revisión y aprobación»")
    expect(field.text).toContain("el contenido predefinido «Firmas de revisión y aprobación»")
    expect(definitions).toEqual([])
  })

  it("deletes a variable nobody uses", async () => {
    const edited = variables()
    delete edited.unidad_organizacion_curricular

    expect((await save(visualDraft({ variables: edited }))).text).toBe(SAVED)

    expect(written().variables.unidad_organizacion_curricular).toBeUndefined()
  })

  it("creates, renames and deletes presets, taking the content from their field", async () => {
    const edited = presets()
      .filter((preset) => preset.key !== "verificacion_bibliografia")
      .map((preset) => (preset.key === "firmas" ? { ...preset, label: "Firmas" } : preset))
    edited.push({ key: "descripcion_base", label: "Descripción base", field: "descripcion" })

    expect((await save(visualDraft({ presets: edited }))).text).toBe(SAVED)

    const saved = written().presets
    expect(saved.map((preset) => [preset.key, preset.label])).toEqual(edited.map((preset) => [preset.key, preset.label]))
    const description = templates.template!.sections.flatMap((section) => section.blocks).find((block) => block.key === "descripcion")!.fields[0]
    expect(JSON.stringify(saved.at(-1)!.content)).toBe(JSON.stringify(description.content))
  })

  const storedAfter = (body: unknown) => {
    const draft = new DraftRequest(prepareDraft(toRuntime(JSON.parse(JSON.stringify(body))) as PhpRecord), templates.template!.definition)
    const definition = draft.definition()
    const text = JSON.stringify(phpShape(definition))
    templates.template = { ...buildDraftTemplate(TEMPLATE_ID, validatedSections(draft.input), definition), definition: trustedDefinition(phpJsonDecode(text) as PhpRecord) }
    storedDefinition = text
  }
  const paragraph = (value: string) => ({ type: "paragraph", content: [{ type: "text", text: value }] })
  const presetContent = (key: string) => JSON.stringify(written().presets.find((preset) => preset.key === key)!.content)

  it("takes the content of every preset from its field as the save leaves it", async () => {
    const stored = { type: "doc", content: [paragraph("Firmas guardadas antes")] }
    const definition = templates.template!.definition
    templates.template = { ...templates.template!, definition: { ...definition, presets: (definition.presets as Record<string, unknown>[]).map((preset) => (preset.key === "firmas" ? { ...preset, content: stored } : preset)) } }
    const draft = visualDraft()
    const subject = draft.sections.flatMap((section) => section.fields).find((field) => field.key === "asignatura")!
    subject.content = { ...subject.content, content: [...(subject.content.content as unknown[]), paragraph("Texto nuevo de la identificación")] }

    expect((await save(draft)).text).toBe(SAVED)

    expect(presetContent("identificacion")).toContain("Texto nuevo de la identificación")
    expect(presetContent("firmas")).not.toContain("Firmas guardadas antes")
  })

  it("saves nothing when the JSON exported after that visual save comes back, nor for an untouched draft", async () => {
    const draft = visualDraft()
    const subject = draft.sections.flatMap((section) => section.fields).find((field) => field.key === "asignatura")!
    subject.content = { ...subject.content, content: [...(subject.content.content as unknown[]), paragraph("Texto nuevo de la identificación")] }
    storedAfter(draft)
    expect(JSON.stringify(templates.template!.definition.presets)).toContain("Texto nuevo de la identificación")

    expect(await save(exported())).toEqual(UNCHANGED)
    expect(await save(visualDraft())).toEqual(UNCHANGED)
    expect(await save(visualDraft({ presets: presets() }))).toEqual(UNCHANGED)
    expect(log.filter((line) => line.startsWith("definition") || line.startsWith("sync"))).toEqual([])
  })

  it("keeps the spaces around the texts of a field and of its preset", async () => {
    const signatures = {
      type: "doc",
      content: [
        { type: "paragraph", attrs: { textAlign: "left" }, content: [{ type: "text", text: "Fecha de revisión: " }, { type: "variable", attrs: { id: "fecha_revision", label: "fecha_revision" } }] },
        { type: "paragraph", attrs: { textAlign: "left" }, content: [{ type: "text", text: "Puntualidad:", marks: [{ type: "bold" }] }, { type: "text", text: " en las clases" }] },
      ],
    }

    expect((await save(withContent(visualDraft(), "firmas", signatures))).text).toBe(SAVED)

    const stored = JSON.stringify(contents)
    expect(stored).toContain('"text":"Fecha de revisión: "')
    expect(stored).toContain('"text":" en las clases"')
    expect(presetContent("firmas")).toContain('"text":"Fecha de revisión: "')
  })

  it("keeps the spaces of the texts of a table that the save sends back as it is", async () => {
    const identification = structuredClone(templates.template!.definition.blocks.identificacion) as Record<string, unknown>

    expect((await save(visualDraft({ title: "Otro título", block_changes: { identificacion: identification } }))).text).toBe(SAVED)

    const saved = written() as unknown as { blocks: Record<string, { layout: unknown }>; document: { title: { text: string } } }
    const layout = JSON.stringify(saved.blocks.identificacion.layout)
    expect(layout).toContain('"text":"FACULTAD: "')
    expect(layout).toContain('"text":"Tipo de discapacidad: "')
    expect(layout).toBe(JSON.stringify(identification.layout))
    expect(saved.document.title.text).toBe("Otro título")
  })

  it("keeps the spaces of the texts of a table applied from «Código»", async () => {
    const identification = structuredClone(templates.template!.definition.blocks.identificacion) as Record<string, unknown>

    expect((await save(visualDraft({ title: "Otro título", block_code: { identificacion: identification } }))).text).toBe(SAVED)

    const saved = written() as unknown as { blocks: Record<string, { layout: unknown }> }
    const layout = JSON.stringify(saved.blocks.identificacion.layout)
    expect(layout).toContain('"text":"FACULTAD: "')
    expect(layout).toContain('"text":"Tipo de discapacidad: "')
    expect(layout).toBe(JSON.stringify(identification.layout))
  })

  it("refuses a preset with a repeated key or a field that is not in the template", async () => {
    const repeated = await save(visualDraft({ presets: [...presets(), { key: "firmas", label: "Otra", field: "firmas" }] }))
    expect(repeated.status).toBe(422)
    expect(repeated.text).toContain("la clave «firmas» está repetida")

    const missing = await save(visualDraft({ presets: [{ key: "otro", label: "Otro", field: "no_existe" }] }))
    expect(missing.status).toBe(422)
    expect(missing.text).toContain("«no_existe» no es un campo de la plantilla")
  })

  it("writes nothing when the variables and presets come back as they are", async () => {
    expect(await save(visualDraft({ variables: variables(), presets: presets() }))).toEqual(UNCHANGED)

    expect(log).toEqual(["begin", `lock ${TEMPLATE_ID}`, "commit"])
  })

  it("keeps the spaces of the variable texts sent through the request", async () => {
    const edited = variables()
    edited.sede = { etiqueta: "Sede", fuente: "identificacion.campus_docente", ejemplo: " Matriz ", igual_a: "Sí " }

    expect((await save(visualDraft({ variables: edited, presets: [...presets(), { key: "base", label: " Base ", field: "descripcion" }] }))).text).toBe(SAVED)

    expect(written().variables.sede).toEqual({ label: "Sede", source: "identification.teacher_campus", sample: " Matriz ", equals: "Sí " })
    expect(written().presets.at(-1)!.label).toBe(" Base ")
  })
})
