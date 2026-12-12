// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest"
import { templateFormSchema } from "@silabos/shared/schemas/templateForm"
import type { NamedOptionEntry } from "@silabos/shared/lib/optionBank"
import { CAREER_PROFILE_FINALIZED, CAREER_PROFILE_PROCESS_PAUSED } from "@silabos/shared/lib/careerProfileLock"
import golden from "../http/__fixtures__/laravel-golden.json"
import { apiRequest, fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import { formTemplate } from "../configuration/formTemplate"
import { officialDefinition, officialSections } from "../configuration/officialTemplate"
import { fakeTemplateStore, type FakeTemplateWorld } from "../configuration/testing"
import type { SyllabusTemplate } from "../configuration/templatePresentation"
import {
  destroyOptionBankEntry,
  OPTION_NAME_TOO_LONG,
  OPTION_TARGET_UNKNOWN,
  OPTION_TOO_LONG,
  OPTIONS_REQUIRED,
  OPTIONS_TOO_MANY,
  showOptionBank,
  storeOptionBankEntry,
  templateOptionTargets,
  updateOptionBankEntry,
  type OptionBankInput,
  type OptionBankStore,
} from "./optionBank"

const SESSION_ID = golden.sessionId
const cookie = `${golden.cookieName}=${encodeURIComponent(sessionCookie(SESSION_ID))}`
const CAREER = "01a1c5bc-79ca-7331-8f0f-66d63f61c699"
const OTHER = "01a1c5bc-79ce-710d-bc0a-31ddfa3fcff9"
const FIRST = "0a000000-0000-4000-8000-000000000001"
const FOREIGN = "0a000000-0000-4000-8000-000000000009"
const CREATED = "0a000000-0000-4000-8000-0000000000aa"
const MISSING = "0a000000-0000-4000-8000-0000000000ff"
const FORBIDDEN = { message: "" }
const VALID = { options: ["Uno"], targets: ["metodologia"] }
const EDIT = { name: "Conducta", options: ["Liderazgo", "Respeto"], targets: ["conducta_etica"] }

const OFFICIAL_TARGETS = [
  "asignatura/disability.type",
  "asignatura/disability.description",
  "correquisitos_asignatura",
  "formacion_docente",
  "descripcion",
  "objetivo_general",
  "objetivos_especificos/objetivos",
  "resultados_aprendizaje/resultados",
  "habilidades_blandas",
  "unidades/unidades.nombre",
  "unidades/unidades.resultado",
  "unidades/unidades.semanas.contenidos",
  "unidades/unidades.semanas.acd",
  "unidades/unidades.semanas.ape",
  "unidades/unidades.semanas.aa",
  "unidades/unidades.semanas.evaluacion",
  "metodologia",
  "tecnicas_ensenanza",
  "recursos_medios",
  "herramientas_tic",
  "ambientes_aprendizaje",
  "contribucion_perfil/filas.resultado",
  "contribucion_perfil/filas.perfil",
  "conducta_etica",
  "bibliografia/libros.autor",
  "bibliografia/libros.titulo",
  "bibliografia/libros.anio",
  "bibliografia/libros.ciudad",
  "bibliografia/libros.editorial",
  "bibliografia/libros.isbn",
  "bibliografia/libros.codigo",
  "bibliografia_complementaria/libros.autor",
  "bibliografia_complementaria/libros.titulo",
  "bibliografia_complementaria/libros.anio",
  "bibliografia_complementaria/libros.ciudad",
  "bibliografia_complementaria/libros.editorial",
  "bibliografia_complementaria/libros.isbn",
  "bibliografia_complementaria/libros.codigo",
]

function officialTemplate(): SyllabusTemplate {
  return {
    id: "t-1",
    modifiedAt: null,
    definition: officialDefinition(),
    sections: officialSections().map((section, index) => ({
      id: `s-${index}`,
      key: section.key,
      title: section.title,
      orientation: section.orientation,
      position: index + 1,
      blocks: section.fields.map((field, position) => ({
        id: `b-${index}-${position}`,
        key: field.key,
        title: field.label ?? "",
        position,
        fields: [{ id: `f-${index}-${position}`, blockId: `b-${index}-${position}`, key: field.key, label: field.label ?? "", responsible: field.responsible, content: field.content }],
      })),
    })),
  }
}

let world: FakeWorld
let templateWorld: FakeTemplateWorld
let activeCareers: Set<string>
let blocks: Map<string, string>
let rows: Array<NamedOptionEntry & { careerId: string }>

const store = (): OptionBankStore => ({
  careerActive: async (id) => activeCareers.has(id),
  forCareer: async (careerId) => rows.filter((row) => row.careerId === careerId).map(({ id, name, options, targets }) => ({ id, name, options, targets })),
  optionCareer: async (id) => rows.find((row) => row.id === id)?.careerId ?? null,
  insert: async (id, careerId, input: OptionBankInput) => {
    rows.push({ id, careerId, ...input })
    return { id, ...input }
  },
  update: async (id, input) => {
    const row = rows.find((candidate) => candidate.id === id)
    if (row === undefined) return null
    Object.assign(row, input)
    return { id, name: row.name, options: row.options, targets: row.targets }
  },
  remove: async (id) => {
    rows = rows.filter((row) => row.id !== id)
  },
})

const deps = () => ({
  bridge: fakeDeps(world),
  store: store(),
  templates: fakeTemplateStore(templateWorld),
  careerBlock: async (careerId: string) => blocks.get(careerId) ?? null,
  newId: () => CREATED,
})

function asRole(role: string, careerId: string | null = CAREER) {
  world.assignments = [makeAssignment({ role, careerId })]
}

const WRITE_HEADERS = { "x-csrf-token": golden.csrfToken, "content-type": "application/json" }

function send(path: string, method: string, body?: unknown): Request {
  const base = apiRequest(path, { cookie, method, headers: WRITE_HEADERS })
  return body === undefined ? base : new Request(base, { body: JSON.stringify(body) })
}

async function read(response: Response): Promise<{ status: number; json: unknown }> {
  return { status: response.status, json: await response.json() }
}

beforeEach(() => {
  world = {
    sessions: new Map([[SESSION_ID, { payload: sessionPayload(loggedInAttributes()), lastActivity: NOW - 60 }]]),
    users: [makeUser()],
    assignments: [],
  }
  templateWorld = { template: officialTemplate() }
  activeCareers = new Set([CAREER, OTHER])
  blocks = new Map()
  rows = [
    { id: FIRST, careerId: CAREER, name: "Habilidades", options: ["Trabajo en equipo", "Liderazgo"], targets: ["habilidades_blandas"] },
    { id: FOREIGN, careerId: OTHER, name: null, options: ["Otra"], targets: ["descripcion"] },
  ]
})

describe("option targets of the form", () => {
  it("are the questions answered with free text, under the name of the section and of the question", () => {
    const question = (clave: string, nombre: string, rest: object) => ({ clave, nombre, obligatoria: false, ...rest })
    const form = templateFormSchema.parse({
      secciones: [
        {
          clave: "plan",
          titulo: "Plan",
          preguntas: [
            question("resumen", "Resumen", { tipo: "parrafo" }),
            question("sintesis", "Síntesis", { tipo: "parrafo", obligatoria: true }),
            question("tema", "Tema", { tipo: "corta" }),
            question("metodos", "Métodos", { tipo: "lista" }),
            question("modalidad", "Modalidad", { tipo: "opciones", ajustes: { opciones: ["Presencial", "En línea"] } }),
            question("horas", "Horas", { tipo: "numero" }),
          ],
        },
      ],
    })
    const template = formTemplate(officialTemplate(), form)

    expect(templateOptionTargets(template.definition, template.sections)).toEqual([
      { id: "resumen", label: "Resumen", group: "Plan" },
      { id: "sintesis", label: "Síntesis", group: "Plan" },
      { id: "tema", label: "Tema", group: "Plan" },
    ])
  })
})

describe("option targets of the official template", () => {
  it("lists every free text field and every text column of the block tables, without institutional fields, choices or hours", () => {
    const template = officialTemplate()
    const targets = templateOptionTargets(template.definition, template.sections)
    expect(targets.map((target) => target.id)).toEqual(OFFICIAL_TARGETS)
    expect(targets.find((target) => target.id === "unidades/unidades.semanas.contenidos")).toEqual({
      id: "unidades/unidades.semanas.contenidos",
      label: "Unidades — Contenidos temáticos",
      group: "6. Distribución y planificación de las unidades curriculares",
    })
    expect(targets.find((target) => target.id === "asignatura/disability.description")).toEqual({
      id: "asignatura/disability.description",
      label: "1. Identificación institucional — Breve descripción",
      group: "1. Identificación institucional",
    })
  })
})

describe("GET /api/v1/coordination/option-bank", () => {
  const path = "/api/v1/coordination/option-bank"

  it("answers the entries of the coordinator's career and the targets of the current template", async () => {
    asRole("coordinador")
    const { status, json } = await read(await showOptionBank(apiRequest(path, { cookie }), deps()))
    expect(status).toBe(200)
    const body = json as { entries: unknown[]; targets: Array<{ id: string }> }
    expect(Object.keys(body)).toEqual(["entries", "targets"])
    expect(body.entries).toEqual([{ id: FIRST, name: "Habilidades", options: ["Trabajo en equipo", "Liderazgo"], targets: ["habilidades_blandas"] }])
    expect(body.targets.map((target) => target.id)).toEqual(OFFICIAL_TARGETS)
  })

  it("answers 403 to a teacher, to the library and to an inactive career, and 401 without a session", async () => {
    for (const role of ["docente", "bibliotecario"]) {
      asRole(role)
      expect(await read(await showOptionBank(apiRequest(path, { cookie }), deps()))).toEqual({ status: 403, json: FORBIDDEN })
    }
    asRole("coordinador")
    activeCareers.delete(CAREER)
    expect(await read(await showOptionBank(apiRequest(path, { cookie }), deps()))).toEqual({ status: 403, json: FORBIDDEN })
    expect(await read(await showOptionBank(apiRequest(path), deps()))).toEqual({ status: 401, json: { message: "Unauthenticated." } })
  })

  it("lets the administrator read the career in the address, and only there", async () => {
    asRole("administrador", null)
    expect((await read(await showOptionBank(apiRequest(path, { cookie }), deps()))).status).toBe(403)
    const admin = await read(await showOptionBank(apiRequest(`/api/v1/admin/careers/${OTHER}/option-bank`, { cookie }), deps(), OTHER))
    expect(admin.status).toBe(200)
    expect((admin.json as { entries: unknown[] }).entries).toEqual([{ id: FOREIGN, name: null, options: ["Otra"], targets: ["descripcion"] }])
  })

  it("does not let a coordinator name a career in the address", async () => {
    asRole("coordinador")
    expect((await read(await showOptionBank(apiRequest(`/api/v1/admin/careers/${OTHER}/option-bank`, { cookie }), deps(), OTHER))).status).toBe(403)
  })
})

describe("POST /api/v1/coordination/option-bank", () => {
  const path = "/api/v1/coordination/option-bank"

  it("adds trimmed options with their targets once each, skipping empty boxes", async () => {
    asRole("coordinador")
    const body = {
      options: ["  Aprendizaje basado en problemas  ", "", "   ", "Estudio de casos", "Aprendizaje basado en problemas"],
      targets: ["metodologia", "unidades/unidades.semanas.acd", "metodologia"],
    }
    expect(await read(await storeOptionBankEntry(send(path, "POST", body), deps()))).toEqual({
      status: 200,
      json: {
        message: "Opciones agregadas.",
        entry: { id: CREATED, name: null, options: ["Aprendizaje basado en problemas", "Estudio de casos"], targets: ["metodologia", "unidades/unidades.semanas.acd"] },
      },
    })
    expect(rows.find((row) => row.id === CREATED)).toMatchObject({ careerId: CAREER, options: ["Aprendizaje basado en problemas", "Estudio de casos"] })
  })

  it.each([
    [{ options: [], targets: ["metodologia"] }, { options: [OPTIONS_REQUIRED] }],
    [{ options: ["", "  "], targets: ["metodologia"] }, { options: [OPTIONS_REQUIRED] }],
    [{ targets: ["metodologia"] }, { options: [OPTIONS_REQUIRED] }],
    [{ text: "Uno", targets: ["metodologia"] }, { options: [OPTIONS_REQUIRED] }],
    [{ options: ["Uno", "x".repeat(1001)], targets: ["metodologia"] }, { options: [OPTION_TOO_LONG] }],
    [{ options: Array.from({ length: 51 }, (_, index) => `Opción ${index}`), targets: ["metodologia"] }, { options: [OPTIONS_TOO_MANY] }],
    [{ name: "x".repeat(121), options: ["Uno"], targets: ["metodologia"] }, { name: [OPTION_NAME_TOO_LONG] }],
    [{ options: ["Uno"], targets: ["metodologia", "no_existe"] }, { targets: [OPTION_TARGET_UNKNOWN] }],
    [{ options: ["Uno"], targets: ["componentes_evaluacion"] }, { targets: [OPTION_TARGET_UNKNOWN] }],
    [{ options: ["Uno"], targets: ["unidades/unidades.semanas.acd_h"] }, { targets: [OPTION_TARGET_UNKNOWN] }],
    [{ options: ["Uno"], targets: [3] }, { targets: [OPTION_TARGET_UNKNOWN] }],
  ])("rejects %j with Spanish messages and saves nothing", async (body, errors) => {
    asRole("coordinador")
    const { status, json } = await read(await storeOptionBankEntry(send(path, "POST", body), deps()))
    expect(status).toBe(422)
    expect((json as { errors: unknown }).errors).toEqual(errors)
    expect(rows).toHaveLength(2)
  })

  it.each([
    ["  Métodos activos  ", "Métodos activos"],
    ["   ", null],
    [undefined, null],
  ])("saves the group name %j as %j", async (name, saved) => {
    asRole("coordinador")
    const { status, json } = await read(await storeOptionBankEntry(send(path, "POST", { ...VALID, name }), deps()))
    expect(status).toBe(200)
    expect((json as { entry: { name: unknown } }).entry.name).toBe(saved)
    expect(rows.find((row) => row.id === CREATED)?.name).toBe(saved)
  })

  it("accepts a name of 120 characters", async () => {
    asRole("coordinador")
    const name = "á".repeat(120)
    const { status, json } = await read(await storeOptionBankEntry(send(path, "POST", { ...VALID, name }), deps()))
    expect(status).toBe(200)
    expect((json as { entry: { name: unknown } }).entry.name).toBe(name)
  })

  it.each([[{ options: ["Uno"], targets: [] }], [{ options: ["Uno"] }]])("saves %j without fields, so it shows nowhere", async (body) => {
    asRole("coordinador")
    const { status, json } = await read(await storeOptionBankEntry(send(path, "POST", body), deps()))
    expect(status).toBe(200)
    expect((json as { entry: unknown }).entry).toEqual({ id: CREATED, name: null, options: ["Uno"], targets: [] })
    expect(rows.find((row) => row.id === CREATED)?.targets).toEqual([])
  })

  it("accepts 50 options of 1000 characters", async () => {
    asRole("coordinador")
    const options = Array.from({ length: 50 }, (_, index) => `${index}${"á".repeat(1000 - String(index).length)}`)
    const { status, json } = await read(await storeOptionBankEntry(send(path, "POST", { options, targets: ["metodologia"] }), deps()))
    expect(status).toBe(200)
    expect((json as { entry: { options: string[] } }).entry.options).toEqual(options)
  })

  it.each([CAREER_PROFILE_PROCESS_PAUSED, CAREER_PROFILE_FINALIZED])("refuses the coordinator while the career project is locked: %s", async (reason) => {
    asRole("coordinador")
    blocks.set(CAREER, reason)
    expect(await read(await storeOptionBankEntry(send(path, "POST", VALID), deps()))).toEqual({
      status: 422,
      json: { message: reason, errors: { process: [reason] } },
    })
    expect(rows).toHaveLength(2)
  })

  it("lets the administrator add to the career in the address even with the process locked", async () => {
    asRole("administrador", null)
    blocks.set(OTHER, CAREER_PROFILE_FINALIZED)
    const { status } = await read(await storeOptionBankEntry(send(`/api/v1/admin/careers/${OTHER}/option-bank`, "POST", VALID), deps(), OTHER))
    expect(status).toBe(200)
    expect(rows.find((row) => row.id === CREATED)?.careerId).toBe(OTHER)
  })

  it("answers 403 to a teacher", async () => {
    asRole("docente")
    expect((await storeOptionBankEntry(send(path, "POST", VALID), deps())).status).toBe(403)
  })
})

describe("PUT and DELETE /api/v1/coordination/option-bank/{option}", () => {
  const path = (id: string) => `/api/v1/coordination/option-bank/${id}`

  it("saves the options and targets of an entry of the career", async () => {
    asRole("coordinador")
    expect(await read(await updateOptionBankEntry(send(path(FIRST), "PUT", EDIT), FIRST, deps()))).toEqual({
      status: 200,
      json: { message: "Opciones guardadas.", entry: { id: FIRST, ...EDIT } },
    })
  })

  it("answers 404 for an entry of another career or one that does not exist", async () => {
    asRole("coordinador")
    for (const id of [FOREIGN, MISSING]) {
      expect((await updateOptionBankEntry(send(path(id), "PUT", EDIT), id, deps())).status).toBe(404)
      expect((await destroyOptionBankEntry(send(path(id), "DELETE"), id, deps())).status).toBe(404)
    }
    expect(rows.find((row) => row.id === FOREIGN)?.options).toEqual(["Otra"])
  })

  it("validates the edit like the creation", async () => {
    asRole("coordinador")
    const { status, json } = await read(await updateOptionBankEntry(send(path(FIRST), "PUT", { options: [], targets: [] }), FIRST, deps()))
    expect(status).toBe(422)
    expect((json as { errors: unknown }).errors).toEqual({ options: [OPTIONS_REQUIRED] })
  })

  it("refuses edits and deletions while the career project is locked", async () => {
    asRole("coordinador")
    blocks.set(CAREER, CAREER_PROFILE_PROCESS_PAUSED)
    expect((await updateOptionBankEntry(send(path(FIRST), "PUT", EDIT), FIRST, deps())).status).toBe(422)
    expect(await read(await destroyOptionBankEntry(send(path(FIRST), "DELETE"), FIRST, deps()))).toEqual({
      status: 422,
      json: { message: CAREER_PROFILE_PROCESS_PAUSED, errors: { process: [CAREER_PROFILE_PROCESS_PAUSED] } },
    })
    expect(rows.find((row) => row.id === FIRST)?.options).toEqual(["Trabajo en equipo", "Liderazgo"])
  })

  it("deletes an entry of the career", async () => {
    asRole("coordinador")
    expect(await read(await destroyOptionBankEntry(send(path(FIRST), "DELETE"), FIRST, deps()))).toEqual({ status: 200, json: { message: "Opciones eliminadas." } })
    expect(rows.map((row) => row.id)).toEqual([FOREIGN])
  })

  it("lets the administrator edit and delete in the career of the address only", async () => {
    asRole("administrador", null)
    const admin = (id: string) => `/api/v1/admin/careers/${OTHER}/option-bank/${id}`
    expect((await updateOptionBankEntry(send(admin(FIRST), "PUT", EDIT), FIRST, deps(), OTHER)).status).toBe(404)
    expect((await updateOptionBankEntry(send(admin(FOREIGN), "PUT", { options: ["Una"], targets: ["descripcion"] }), FOREIGN, deps(), OTHER)).status).toBe(200)
    expect((await destroyOptionBankEntry(send(admin(FOREIGN), "DELETE"), FOREIGN, deps(), OTHER)).status).toBe(200)
    expect(rows.map((row) => row.id)).toEqual([FIRST])
  })
})
