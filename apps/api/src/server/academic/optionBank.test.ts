// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest"
import { templateFormSchema } from "@silabos/shared/schemas/templateForm"
import type { NamedOptionEntry } from "@silabos/shared/lib/optionBank"
import { CAREER_PROFILE_FINALIZED } from "@silabos/shared/lib/careerProfileLock"
import golden from "../http/__fixtures__/laravel-golden.json"
import { apiRequest, fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import { formTemplate } from "../configuration/formTemplate"
import { officialDefinition, officialSections } from "../configuration/officialTemplate"
import { fakeTemplateStore, type FakeTemplateWorld } from "../configuration/testing"
import type { SyllabusTemplate } from "../configuration/templatePresentation"
import {
  destroyOptionBankEntry,
  OPTION_CYCLE_UNKNOWN,
  OPTION_NAME_REQUIRED,
  OPTION_SUBJECT_UNKNOWN,
  OPTION_NAME_TOO_LONG,
  OPTION_TARGET_UNKNOWN,
  OPTION_TOO_LONG,
  OPTIONS_REQUIRED,
  OPTIONS_TOO_MANY,
  optionVersion,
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
const VERSION = expect.stringMatching(/^[\da-f]{24}$/)
const VALID = { name: "Métodos", options: ["Uno"], targets: ["metodologia"] }
const EDIT = { name: "Conducta", options: ["Liderazgo", "Respeto"], targets: ["conducta_etica"] }
const ALGEBRA = "0f000000-0000-4000-8000-000000000001"
const CALIDAD = "0f000000-0000-4000-8000-000000000008"
const SUBJECTS = [
  { id: ALGEBRA, code: "SW-B1-002", name: "Álgebra Lineal", cycle: 1, malla: "SW-2024" },
  { id: CALIDAD, code: "SW-P8-001", name: "Calidad de Software", cycle: 8, malla: "SW-2024" },
]

const question = (clave: string, nombre: string, rest: object) => ({ clave, nombre, obligatoria: false, ...rest })

const FORM = templateFormSchema.parse({
  secciones: [
    {
      clave: "perfil",
      titulo: "Perfil",
      preguntas: [
        question("habilidades_blandas", "Habilidades blandas", { tipo: "parrafo" }),
        question("descripcion", "Descripción", { tipo: "parrafo", obligatoria: true }),
        question("conducta_etica", "Conducta ética", { tipo: "corta" }),
      ],
    },
    {
      clave: "metodo",
      titulo: "Metodología",
      preguntas: [
        question("metodologia", "Metodología", { tipo: "parrafo" }),
        question("objetivos", "Objetivos", { tipo: "lista" }),
        question("componentes_evaluacion", "Componentes", { tipo: "opciones", ajustes: { opciones: ["Examen", "Proyecto"] } }),
        question("horas", "Horas", { tipo: "numero" }),
      ],
    },
  ],
})

const FORM_TARGETS = ["habilidades_blandas", "descripcion", "conducta_etica", "metodologia", "objetivos"]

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
  forCareer: async (careerId) => rows.filter((row) => row.careerId === careerId).map(({ id, name, options, targets, cycles, subjects }) => ({ id, name, options, targets, cycles, subjects })),
  subjects: async (careerId) => (careerId === CAREER ? SUBJECTS : []),
  optionCareer: async (id) => rows.find((row) => row.id === id)?.careerId ?? null,
  insert: async (id, careerId, input: OptionBankInput) => {
    rows.push({ id, careerId, ...input })
    return { id, ...input }
  },
  update: async (id, input, edited) => {
    const row = rows.find((candidate) => candidate.id === id)
    if (row === undefined) return null
    if (edited !== null && edited !== optionVersion(row)) return "changed"
    Object.assign(row, input)
    return { id, name: row.name, options: row.options, targets: row.targets, cycles: row.cycles, subjects: row.subjects }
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
  templateWorld = { template: formTemplate(officialTemplate(), FORM) }
  activeCareers = new Set([CAREER, OTHER])
  blocks = new Map()
  rows = [
    { id: FIRST, careerId: CAREER, name: "Habilidades", options: ["Trabajo en equipo", "Liderazgo"], targets: ["habilidades_blandas", "ya_no_esta"], cycles: [1], subjects: [ALGEBRA, "0f000000-0000-4000-8000-0000000000ff"] },
    { id: FOREIGN, careerId: OTHER, name: null, options: ["Otra"], targets: ["descripcion"], cycles: [], subjects: [] },
  ]
})

describe("option targets of the form", () => {
  it("are the questions where the teacher writes text, under the name of the section and of the question", () => {
    const template = formTemplate(officialTemplate(), FORM)

    expect(templateOptionTargets(template.definition, template.sections)).toEqual([
      { id: "habilidades_blandas", label: "Habilidades blandas", group: "Perfil" },
      { id: "descripcion", label: "Descripción", group: "Perfil" },
      { id: "conducta_etica", label: "Conducta ética", group: "Perfil" },
      { id: "metodologia", label: "Metodología", group: "Metodología" },
      { id: "objetivos", label: "Objetivos", group: "Metodología" },
    ])
  })
})

describe("GET /api/v1/coordination/option-bank", () => {
  const path = "/api/v1/coordination/option-bank"

  it("answers the entries of the coordinator's career, without the questions and subjects no longer there but counting them, and the targets of the current template", async () => {
    asRole("coordinador")
    const { status, json } = await read(await showOptionBank(apiRequest(path, { cookie }), deps()))
    expect(status).toBe(200)
    const body = json as { entries: unknown[]; targets: Array<{ id: string }> }
    expect(Object.keys(body)).toEqual(["entries", "targets", "subjects"])
    expect(body.entries).toEqual([{ id: FIRST, name: "Habilidades", options: ["Trabajo en equipo", "Liderazgo"], targets: ["habilidades_blandas"], cycles: [1], subjects: [ALGEBRA], lost_targets: 1, lost_subjects: 1, version: VERSION }])
    expect((json as { subjects: unknown }).subjects).toEqual(SUBJECTS)
    expect(body.targets.map((target) => target.id)).toEqual(FORM_TARGETS)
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
    expect((admin.json as { entries: unknown[] }).entries).toEqual([{ id: FOREIGN, name: null, options: ["Otra"], targets: ["descripcion"], cycles: [], subjects: [], lost_targets: 0, lost_subjects: 0, version: VERSION }])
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
      name: "  Métodos activos  ",
      options: ["  Aprendizaje basado en problemas  ", "", "   ", "Estudio de casos", "Aprendizaje basado en problemas"],
      targets: ["metodologia", "objetivos", "metodologia"],
    }
    expect(await read(await storeOptionBankEntry(send(path, "POST", body), deps()))).toEqual({
      status: 200,
      json: {
        message: "Opciones agregadas.",
        entry: { id: CREATED, name: "Métodos activos", options: ["Aprendizaje basado en problemas", "Estudio de casos"], targets: ["metodologia", "objetivos"], cycles: [], subjects: [], version: VERSION },
      },
    })
    expect(rows.find((row) => row.id === CREATED)).toMatchObject({ careerId: CAREER, options: ["Aprendizaje basado en problemas", "Estudio de casos"] })
  })

  it.each([
    [{ name: "Métodos", options: [], targets: ["metodologia"] }, { options: [OPTIONS_REQUIRED] }],
    [{ name: "Métodos", options: ["", "  "], targets: ["metodologia"] }, { options: [OPTIONS_REQUIRED] }],
    [{ name: "Métodos", targets: ["metodologia"] }, { options: [OPTIONS_REQUIRED] }],
    [{ name: "Métodos", text: "Uno", targets: ["metodologia"] }, { options: [OPTIONS_REQUIRED] }],
    [{ name: "Métodos", options: ["Uno", "x".repeat(1001)], targets: ["metodologia"] }, { options: [OPTION_TOO_LONG] }],
    [{ name: "Métodos", options: Array.from({ length: 51 }, (_, index) => `Opción ${index}`), targets: ["metodologia"] }, { options: [OPTIONS_TOO_MANY] }],
    [{ options: ["Uno"], targets: ["metodologia"] }, { name: [OPTION_NAME_REQUIRED] }],
    [{ name: "   ", options: ["Uno"], targets: ["metodologia"] }, { name: [OPTION_NAME_REQUIRED] }],
    [{ name: "x".repeat(121), options: ["Uno"], targets: ["metodologia"] }, { name: [OPTION_NAME_TOO_LONG] }],
    [{ name: "Métodos", options: ["Uno"], targets: ["metodologia", "no_existe"] }, { targets: [OPTION_TARGET_UNKNOWN] }],
    [{ name: "Métodos", options: ["Uno"], targets: ["componentes_evaluacion"] }, { targets: [OPTION_TARGET_UNKNOWN] }],
    [{ name: "Métodos", options: ["Uno"], targets: ["horas"] }, { targets: [OPTION_TARGET_UNKNOWN] }],
    [{ name: "Métodos", options: ["Uno"], targets: [3] }, { targets: [OPTION_TARGET_UNKNOWN] }],
  ])("rejects %j with Spanish messages and saves nothing", async (body, errors) => {
    asRole("coordinador")
    const { status, json } = await read(await storeOptionBankEntry(send(path, "POST", body), deps()))
    expect(status).toBe(422)
    expect((json as { errors: unknown }).errors).toEqual(errors)
    expect(rows).toHaveLength(2)
  })

  it("accepts a name of 120 characters", async () => {
    asRole("coordinador")
    const name = "á".repeat(120)
    const { status, json } = await read(await storeOptionBankEntry(send(path, "POST", { ...VALID, name }), deps()))
    expect(status).toBe(200)
    expect((json as { entry: { name: unknown } }).entry.name).toBe(name)
  })

  it.each([[{ name: "Métodos", options: ["Uno"], targets: [] }], [{ name: "Métodos", options: ["Uno"] }]])("saves %j without fields, so it shows nowhere", async (body) => {
    asRole("coordinador")
    const { status, json } = await read(await storeOptionBankEntry(send(path, "POST", body), deps()))
    expect(status).toBe(200)
    expect((json as { entry: unknown }).entry).toEqual({ id: CREATED, name: "Métodos", options: ["Uno"], targets: [], cycles: [], subjects: [], version: VERSION })
    expect(rows.find((row) => row.id === CREATED)?.targets).toEqual([])
  })

  it("saves the cycles and subjects of the group, sorted and once each", async () => {
    asRole("coordinador")
    const ok = await read(await storeOptionBankEntry(send(path, "POST", { ...VALID, cycles: [8, "1", 8], subjects: [CALIDAD, CALIDAD] }), deps()))
    expect(ok.status).toBe(200)
    expect((ok.json as { entry: unknown }).entry).toMatchObject({ cycles: [1, 8], subjects: [CALIDAD] })
    expect(rows.find((row) => row.id === CREATED)).toMatchObject({ cycles: [1, 8], subjects: [CALIDAD] })
  })

  it.each([
    [{ cycles: [3] }, { cycles: [OPTION_CYCLE_UNKNOWN] }],
    [{ cycles: ["uno"] }, { cycles: [OPTION_CYCLE_UNKNOWN] }],
    [{ subjects: ["0f000000-0000-4000-8000-0000000000ff"] }, { subjects: [OPTION_SUBJECT_UNKNOWN] }],
    [{ subjects: [7] }, { subjects: [OPTION_SUBJECT_UNKNOWN] }],
  ])("rejects cycles or subjects that are not in the current curricula: %j", async (scope, errors) => {
    asRole("coordinador")
    const { status, json } = await read(await storeOptionBankEntry(send(path, "POST", { ...VALID, ...scope }), deps()))
    expect(status).toBe(422)
    expect((json as { errors: unknown }).errors).toEqual(errors)
  })

  it("accepts 50 options of 1000 characters", async () => {
    asRole("coordinador")
    const options = Array.from({ length: 50 }, (_, index) => `${index}${"á".repeat(1000 - String(index).length)}`)
    const { status, json } = await read(await storeOptionBankEntry(send(path, "POST", { name: "Métodos", options, targets: ["metodologia"] }), deps()))
    expect(status).toBe(200)
    expect((json as { entry: { options: string[] } }).entry.options).toEqual(options)
  })

  it("refuses the coordinator while the career project is locked", async () => {
    asRole("coordinador")
    blocks.set(CAREER, CAREER_PROFILE_FINALIZED)
    expect(await read(await storeOptionBankEntry(send(path, "POST", VALID), deps()))).toEqual({
      status: 422,
      json: { message: CAREER_PROFILE_FINALIZED, errors: { process: [CAREER_PROFILE_FINALIZED] } },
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

  it("si el grupo cambió después de abrirlo no lo pisa, salvo que se confirme", async () => {
    asRole("coordinador")
    const opened = ((await read(await showOptionBank(apiRequest("/api/v1/coordination/option-bank", { cookie }), deps()))).json as { entries: { version: string }[] }).entries[0]!.version
    const edit = (body: object) => updateOptionBankEntry(send(path(FIRST), "PUT", { ...EDIT, ...body }), FIRST, deps())
    const other = await read(await edit({ name: "De otra persona", version: opened }))
    expect(other.status).toBe(200)
    expect(await read(await edit({ version: opened }))).toEqual({ status: 409, json: { message: expect.stringContaining("Este grupo de opciones cambió en otra ventana"), code: "cambio_simultaneo" } })
    expect(rows.find((row) => row.id === FIRST)?.name).toBe("De otra persona")
    expect((await edit({ version: opened, reemplazar: true })).status).toBe(200)
    expect(rows.find((row) => row.id === FIRST)?.name).toBe(EDIT.name)
  })

  it("saves the options and targets of an entry of the career", async () => {
    asRole("coordinador")
    expect(await read(await updateOptionBankEntry(send(path(FIRST), "PUT", EDIT), FIRST, deps()))).toEqual({
      status: 200,
      json: { message: "Opciones guardadas.", entry: { id: FIRST, ...EDIT, cycles: [], subjects: [], version: VERSION } },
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
    const { status, json } = await read(await updateOptionBankEntry(send(path(FIRST), "PUT", { name: "Conducta", options: [], targets: [] }), FIRST, deps()))
    expect(status).toBe(422)
    expect((json as { errors: unknown }).errors).toEqual({ options: [OPTIONS_REQUIRED] })
  })

  it("refuses edits and deletions while the career project is locked", async () => {
    asRole("coordinador")
    blocks.set(CAREER, CAREER_PROFILE_FINALIZED)
    expect((await updateOptionBankEntry(send(path(FIRST), "PUT", EDIT), FIRST, deps())).status).toBe(422)
    expect(await read(await destroyOptionBankEntry(send(path(FIRST), "DELETE"), FIRST, deps()))).toEqual({
      status: 422,
      json: { message: CAREER_PROFILE_FINALIZED, errors: { process: [CAREER_PROFILE_FINALIZED] } },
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
    expect((await updateOptionBankEntry(send(admin(FOREIGN), "PUT", { name: "Otra", options: ["Una"], targets: ["descripcion"] }), FOREIGN, deps(), OTHER)).status).toBe(200)
    expect((await destroyOptionBankEntry(send(admin(FOREIGN), "DELETE"), FOREIGN, deps(), OTHER)).status).toBe(200)
    expect(rows.map((row) => row.id)).toEqual([FIRST])
  })
})
