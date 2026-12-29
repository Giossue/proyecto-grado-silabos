// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest"
import golden from "../http/__fixtures__/laravel-golden.json"
import { apiRequest, fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import type { TemplateForm } from "@silabos/shared/schemas/templateForm"
import type { PhpRecord } from "./phpValues"
import { fakeTemplateStore, goldenTemplate, TEMPLATE_ID, type FakeTemplateWorld } from "./testing"
import { templateIndex, templateShow, type TemplateBuilderDeps, type TemplateLock } from "./templateBuilder"
import { institutionUrl } from "./institutionalLogos"

const MISSING_RECORD = JSON.stringify({ message: "No se encontró el registro." })

const SESSION_ID = golden.sessionId
const cookie = `${golden.cookieName}=${encodeURIComponent(sessionCookie(SESSION_ID))}`
const FORBIDDEN = '{"message":"No tiene permiso para hacer esto."}'
const POINTER = "Para cambiarla use la pestaña «Código»."

let world: FakeWorld
let templates: FakeTemplateWorld
let lock: TemplateLock | null

const deps = (): TemplateBuilderDeps => ({
  bridge: fakeDeps(world),
  store: fakeTemplateStore(templates),
  locks: { processLock: async () => lock },
})

const index = () => templateIndex(apiRequest("/api/v1/admin/template", { cookie }), deps())
const show = (id = TEMPLATE_ID) => templateShow(apiRequest(`/api/v1/admin/template/${id}`, { cookie }), id, deps())

async function json(response: Response): Promise<{ status: number; body: PhpRecord }> {
  return { status: response.status, body: JSON.parse(await response.text()) as PhpRecord }
}

function asRole(role: string) {
  world.assignments = [makeAssignment({ role })]
}

beforeEach(() => {
  world = {
    sessions: new Map([[SESSION_ID, { payload: sessionPayload(loggedInAttributes()), lastActivity: NOW - 60 }]]),
    users: [makeUser()],
    assignments: [],
  }
  asRole("administrador")
  templates = { template: goldenTemplate() }
  lock = null
})

describe("GET admin/template and admin/template/{template}", () => {
  it("returns the builder of the institutional template to the administrator", async () => {
    const response = await show()
    const { status, body } = await json(response.clone())
    expect(status).toBe(200)
    expect(Object.keys(body)).toEqual(["processLock", "processLockDetail", "variables", "goals", "conditionData", "presets", "definition", "blockDesigns", "logos", "template"])
    const data = body.conditionData as { key: string; label: string; numeric: boolean }[]
    expect(data).toContainEqual({ key: "horas_practicas", label: "Horas de prácticas (APE)", numeric: true })
    expect(data).toContainEqual({ key: "modalidad_estudio", label: "Modalidad de estudio", numeric: false })
    expect(data.map(({ key }) => key).filter((key) => /^(fecha_|firma_|marca_)|coordinador|bibliotecario|campus|correquisitos|formacion/.test(key))).toEqual([])
    expect([body.processLock, body.processLockDetail]).toEqual([null, null])
    expect(body.goals).toEqual([
      { key: "horas_docencia", label: "Horas de docencia (ACD)" },
      { key: "horas_practicas", label: "Horas de prácticas (APE)" },
      { key: "horas_autonomas", label: "Horas de aprendizaje autónomo (AA)" },
      { key: "horas_totales", label: "Total de horas del período" },
      { key: "creditos_asignatura", label: "Créditos de la asignatura" },
    ])
    const template = body.template as PhpRecord
    expect(Object.keys(template)).toEqual(["id", "name", "appearance", "layout", "layoutOptions", "titleBlock", "formulario", "version"])
    expect(template.formulario).toEqual({ secciones: [] })
    expect([template.id, template.name, (template.titleBlock as PhpRecord).text]).toEqual([TEMPLATE_ID, "Plantilla institucional de sílabo", "PROGRAMA DE ASIGNATURA (SÍLABO)"])
    expect(body.logos).toEqual({
      institution: await institutionUrl(apiRequest("/api/v1/admin/template")),
      faculty: expect.stringMatching(/\/images\/silabo\/facultad\.jpeg\?v=\d+$/),
      institution_size: { width: 1012, height: 190 },
      faculty_size: { width: 600, height: 180 },
    })
    expect(await (await index()).text()).toBe(await response.text())
  })

  it("sends the form as it is stored", async () => {
    const form = { secciones: [{ clave: "datos", titulo: "Datos", preguntas: [{ clave: "tabla", nombre: "Tabla", tipo: "tabla", obligatoria: true, ajustes: { cuadricula: { type: "table", attrs: {}, content: [] } } }] }] }
    templates.template = { ...goldenTemplate(), form: form as unknown as TemplateForm }
    expect(((await json(await show())).body.template as PhpRecord).formulario).toEqual(form)
  })

  it("opens the official tables in the designer or says why they cannot", async () => {
    const designs = (await json(await show())).body.blockDesigns as Record<string, PhpRecord>
    const books = designs.bibliografia.design as PhpRecord
    const columns = books.columns as PhpRecord[]
    expect(designs.bibliografia.reason).toBeNull()
    expect([books.label, books.list, books.item, books.min, books.max, books.initial]).toEqual(["Bibliografía", "libros", "libro", 1, 40, 1])
    expect(columns.map((column) => column.title)).toEqual(["Autor", "Título", "Año", "Ciudad", "Editorial", "ISBN", "Código"])
    expect([columns[1].type, columns[1].max_length, columns[1].multiline, columns[1].width, columns[1].required]).toEqual(["text", 1000, false, null, true])
    expect(columns[0].required).toBe(false)
    expect(designs.unidades.design).toBeNull()
    expect(designs.unidades.reason).toBe(`Tiene listas o grupos dentro de cada fila. ${POINTER}`)
    expect(designs.identificacion.reason).toBeNull()
    expect(designs.identificacion.design).toMatchObject({ kind: "identificacion", shape: "fixed", group: "disability", questions: [{ key: "answer", type: "choice" }, { key: "type" }, { key: "description" }] })
    expect(designs.evaluacion.reason).toBeNull()
    expect(designs.evaluacion.design).toMatchObject({ kind: "evaluacion", shape: "fixed", tables: [{ when: { variable: "horas_practicas", zero: false } }, { when: { variable: "horas_practicas", zero: true } }] })
  })

  it("reports the active process lock and nothing about template changes during a pause", async () => {
    lock = { period: "2026-1", deliveryOn: "2026-12-01" }
    const { body } = await json(await show())
    expect(body.processLock).toBe("Proceso activo")
    expect(body.processLockDetail).toEqual({ scope: "process", period: "2026-1", delivery_on: "2026-12-01" })
    expect(body).not.toHaveProperty("templateChangedDuringPause")
  })

  it("answers without a template when none exists", async () => {
    templates.template = null
    lock = { period: null, deliveryOn: "2026-12-01" }
    expect(await (await index()).text()).toBe(
      JSON.stringify({ processLock: "Proceso activo", processLockDetail: { scope: "process", period: null, delivery_on: "2026-12-01" }, template: null }),
    )
  })

  it("does not let a non-administrator manage templates", async () => {
    asRole("coordinador")
    expect([(await index()).status, await (await index()).text()]).toEqual([403, FORBIDDEN])
    expect([(await show()).status, await (await show()).text()]).toEqual([403, FORBIDDEN])
  })

  it("answers Laravel's model 404 for unknown templates", async () => {
    const unknown = await show("0199a1c5-0000-7000-8000-000000000999")
    expect({ status: unknown.status, text: await unknown.text() }).toEqual({ status: 404, text: MISSING_RECORD })
  })
})
