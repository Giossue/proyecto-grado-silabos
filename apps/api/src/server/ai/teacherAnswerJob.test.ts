// @vitest-environment node
import type { OptionBankEntry } from "@silabos/shared/lib/optionBank"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { makeAssignment, makeUser } from "../auth/testing"
import type { PhpRecord } from "../configuration/phpValues"
import { aiConfig, type AiConfig } from "./config"
import { AiProviderError, BUSY, type AiAgentStep } from "./gateway"
import { TEACHER_NOT_ALLOWED, userTag } from "./assistantShared"
import type { TraceStep } from "./teacherAssistant"
import { answerTeacherAssistant, failTeacherAssistant, teacherSessionOn, type TeacherAnswerDeps } from "./teacherAnswerJob"
import type { TeacherMessage } from "./teacherAssistantStore"
import { CAREER_ID, fakeTeacherStore, storeWorld, SYLLABUS_ID, type StoreWorld } from "./teacherStoreTesting"
import {
  COORDINATOR_NAME,
  docOf,
  fieldByKey,
  LIBRARIAN_NAME,
  line,
  para,
  SYSTEM_VARIABLES,
  TEACHER_EMAIL,
  TEACHER_NAME,
  teacherWrites,
  variableNode,
  words,
} from "./teacherTesting"
import { call, resetCallSequence, scriptedGateway, testConfig, type ScriptedGateway } from "./testing"

const TEACHER = "d0000000-0000-4000-8000-000000000001"
const OTHER_TEACHER = "d0000000-0000-4000-8000-000000000002"
const OBJECTIVE = "OBJETIVO-RESERVADO comprender las redes"

let world: StoreWorld
let config: AiConfig
let enabled: boolean
let today: string
let active: boolean
let role: string
let gateway: ScriptedGateway
let sequence: number
let bank: Record<string, OptionBankEntry[]>

beforeEach(() => {
  world = storeWorld(TEACHER, ["descripcion", "objetivo_general"])
  teacherWrites(world, "objetivo_general", docOf(line(OBJECTIVE)))
  config = testConfig()
  enabled = true
  today = "2026-11-27"
  active = true
  role = "docente"
  sequence = 0
  bank = {}
  resetCallSequence()
})

const nextId = (prefix: string) => `${prefix}-0000-4000-8000-${String(++sequence).padStart(12, "0")}`

function deps(): TeacherAnswerDeps {
  return {
    store: fakeTeacherStore(world),
    config: () => config,
    enabled: async () => enabled,
    today: () => today,
    teacherSession: teacherSessionOn({
      findUser: async (id) => makeUser({ id, active }),
      effectiveRoleAssignments: async (userId) => [makeAssignment({ userId, role, careerId: CAREER_ID })],
    }),
    gateway: () => gateway,
    appKey: () => "clave-de-prueba",
    now: () => world.clock,
    optionBank: async (syllabusId) => bank[syllabusId] ?? [],
  }
}

function asks(text: string, userId = TEACHER, syllabusId = SYLLABUS_ID): string {
  world.clock++
  const question = nextId("a0000000")
  const answer = nextId("b0000000")
  const base = { syllabusId, userId, sentFields: [], oldProposals: [], errorCode: null, createdAt: world.clock }
  world.messages.push(
    { ...base, id: question, role: "usuario", state: "completado", replyTo: null, content: { texto: text }, key: question },
    { ...base, id: answer, role: "asistente", state: "pendiente", replyTo: question, content: { texto: "" }, key: null },
  )
  return answer
}

function script(...steps: (AiAgentStep | Error)[]): ScriptedGateway {
  gateway = scriptedGateway(steps)
  return gateway
}

const read = (...claves: string[]) => call("leer_campos", { claves })
const reply = (mensaje: string) => call("responder_docente", { mensaje })
const answerOf = (id: string): TeacherMessage => world.messages.find((message) => message.id === id)!
const sent = () => JSON.stringify(gateway.requests)
const idOf = (key: string) => fieldByKey(world.template, key).id

async function ask(text: string, ...steps: (AiAgentStep | Error)[]): Promise<string> {
  script(...steps)
  const id = asks(text)
  await answerTeacherAssistant(id, deps())
  return id
}

describe("the job that answers the teacher", () => {
  it("stores the answer and what was sent, and no proposals", async () => {
    const id = await ask("Mejore la descripción", read("descripcion", "objetivo_general"), reply("Le sugiero:\n\n**Descripción**\n\nEstudia redes."))

    expect(answerOf(id)).toMatchObject({ state: "completado", errorCode: null, content: { texto: "Le sugiero:\n\n**Descripción**\n\nEstudia redes.", pasos: 2 } })
    expect(answerOf(id).sentFields.toSorted()).toEqual([idOf("descripcion"), idOf("objetivo_general")].toSorted())
    expect(answerOf(id).content).not.toHaveProperty("propuestas")
    expect(answerOf(id).oldProposals).toEqual([])
  })

  it("stores what the answer consumed outside its text, and keeps it when the job breaks halfway", async () => {
    const id = await ask("Mejore la descripción", read("descripcion"), reply("Listo."))
    expect(world.consumption.get(id)).toEqual([{ use: "chat", model: "guion", times: 1, usage: { prompt: 200, completion: 20, cached: 160 }, usd: expect.closeTo(0.00003696, 9) }])
    for (const key of ["uso", "uso_documentos", "costo_usd", "version_pasarela"]) expect(answerOf(id).content).not.toHaveProperty(key)

    const broken = asks("Otra vez")
    script(read("descripcion"), new Error("se cayó"))
    await expect(answerTeacherAssistant(broken, deps())).rejects.toThrow("se cayó")
    await failTeacherAssistant(broken, deps())
    expect(answerOf(broken)).toMatchObject({ state: "fallido", content: { texto: "" } })
    expect(world.consumption.get(broken)).toEqual([{ use: "chat", model: "guion", times: 1, usage: { prompt: 100, completion: 10, cached: 80 }, usd: expect.closeTo(0.00001848, 9) }])
    expect(answerOf(broken).content).not.toHaveProperty("progreso")
  })

  it("notes apart the searches on the internet that the provider charged", async () => {
    script(call("buscar_en_sitios_confiables", { consulta: "redes" }), call("leer_sitio_web", { url: "https://scielo.org/a" }), reply("Listo."))
    const id = asks("Busque")
    const web = {
      sites: ["scielo.org", "redalyc.org"],
      search: async (_query: string, paid?: (requests: number) => void) => (paid?.(2), []),
      read: async (url: string, paid?: (requests: number) => void) => (paid?.(1), { titulo: "Redes", url, contenido: "Modelo OSI." }),
    }
    await answerTeacherAssistant(id, { ...deps(), web: async () => web })

    expect(world.consumption.get(id)).toEqual([expect.objectContaining({ use: "chat" }), { use: "busqueda", model: null, times: 3, usage: { prompt: 0, completion: 0, cached: 0 }, usd: expect.closeTo(0.00225, 9) }])
  })

  it("while it works, saves after each tool what it already looked at, so the teacher sees its progress", async () => {
    script(read("descripcion"), call("leer_malla", { ciclo: 1 }), read("objetivo_general"), reply("Listo."))
    const id = asks("Mejore la descripción")
    const seen: unknown[] = []
    const step = gateway.step
    const progress = () => ((answerOf(id).content.progreso ?? []) as TraceStep[]).map(({ funcion, detalle }) => [funcion, ...(detalle ?? [])])
    gateway.step = async (request) => {
      seen.push(progress())
      return step(request)
    }

    await answerTeacherAssistant(id, deps())

    const steps = [["leer_campos", "Descripción"], ["leer_malla", "Ciclo 1"], ["leer_campos", "Objetivo general"]]
    expect(seen).toEqual([[], steps.slice(0, 1), steps.slice(0, 2), steps])
    expect(answerOf(id).content).not.toHaveProperty("progreso")
    expect((answerOf(id).content.traza as TraceStep[]).map(({ funcion }) => funcion)).toEqual(["leer_campos", "leer_malla", "leer_campos", "responder_docente"])
  })

  it("offers the internet search with the trusted pages it is given, built with the config of the job", async () => {
    const built: AiConfig[] = []
    const web = { sites: ["scielo.org"], search: async () => [], read: async (url: string) => ({ titulo: "", url, contenido: "" }) }
    script(reply("Listo."))

    await answerTeacherAssistant(asks("Deme temas"), {
      ...deps(),
      web: async (given) => {
        built.push(given)
        return web
      },
    })

    expect(built).toEqual([config])
    expect(gateway.requests[0].tools.map((tool) => tool.name)).toContain("buscar_en_sitios_confiables")
    expect(gateway.requests[0].messages.at(-1)!.content).toContain("- scielo.org")

    script(reply("Listo."))
    await answerTeacherAssistant(asks("Deme temas"), deps())
    expect(gateway.requests[0].tools.map((tool) => tool.name)).not.toContain("buscar_en_sitios_confiables")
  })

  it("stores the pages it found or read with the answer, numbered, and no sources when it used none", async () => {
    const found = { titulo: "Redes", url: "https://scielo.org/redes", resumen: "Capa física." }
    const web = { sites: ["scielo.org"], search: async () => [found], read: async (url: string) => ({ titulo: "", url, contenido: "" }) }
    script(call("buscar_en_sitios_confiables", { consulta: "redes" }), reply("- Modelo OSI [1]"))
    const id = asks("Deme temas")

    await answerTeacherAssistant(id, { ...deps(), web: async () => web })

    expect(answerOf(id).content).toMatchObject({ texto: "- Modelo OSI [1]", fuentes: [{ n: 1, titulo: "Redes", url: "https://scielo.org/redes", sitio: "scielo.org", resumen: "Capa física." }] })
    const plain = await ask("Mejore la descripción", reply("Listo."))
    expect(answerOf(plain).content).not.toHaveProperty("fuentes")
  })

  it("sends an earlier answer again with the addresses of its numbered pages", async () => {
    const found = { titulo: "Redes", url: "https://scielo.org/redes", resumen: "Capa física." }
    const web = { sites: ["scielo.org"], search: async () => [found], read: async (url: string) => ({ titulo: "", url, contenido: "" }) }
    script(call("buscar_en_sitios_confiables", { consulta: "redes" }), reply("- Modelo OSI [1]"))
    await answerTeacherAssistant(asks("Deme temas"), { ...deps(), web: async () => web })

    await ask("Más corto", reply("Listo."))

    expect(gateway.requests[0].messages[1]).toEqual({ role: "assistant", content: "- Modelo OSI [1]\n\nFuentes: [1] https://scielo.org/redes" })
  })

  it("gives the model the options Coordination prepared for the subject of the syllabus", async () => {
    world.allowed.add("habilidades_blandas")
    bank = { [SYLLABUS_ID]: [{ id: "o1", options: ["Trabajo en equipo"], targets: ["habilidades_blandas"] }], otro: [{ id: "o2", options: ["De otra carrera"], targets: ["habilidades_blandas"] }] }

    await ask("Sugiera habilidades", read("habilidades_blandas"), reply("Leído."))

    expect(JSON.parse(gateway.toolResults(1)[0]).campos[0].opciones_coordinacion).toEqual([{ para: "Habilidades blandas", opciones: ["Trabajo en equipo"] }])
    expect(sent()).not.toContain("De otra carrera")
  })

  it("never sends names, e-mails, system values or identifiers, and identifies the teacher by a pseudonym", async () => {
    fieldByKey(world.template, "descripcion").content = docOf(para(words("Aprobado por: "), ...SYSTEM_VARIABLES.map(variableNode)), para({ type: "response", attrs: { kind: "texto", options: [], value: "" } }))
    teacherWrites(world, "objetivo_general", docOf(para(words("Objetivo de "), ...SYSTEM_VARIABLES.map(variableNode))))
    const table = structuredClone(fieldByKey(world.template, "asignatura").content) as { content: { attrs: PhpRecord }[] }
    table.content[0].attrs.value = { disability: { answer: "si", type: "TIPO-PROTEGIDO", description: "ADAPTACION-PROTEGIDA" } }
    teacherWrites(world, "asignatura", table)
    world.allowed.add("asignatura")

    await ask("Revise todo", read("descripcion", "objetivo_general", "asignatura"), reply("Revisado."))

    expect(gateway.requests).toHaveLength(2)
    for (const request of gateway.requests) expect(request.userTag).toBe(userTag(TEACHER, "clave-de-prueba", "doc"))
    for (const forbidden of [TEACHER_NAME, TEACHER_EMAIL, COORDINATOR_NAME, LIBRARIAN_NAME, TEACHER, SYLLABUS_ID, CAREER_ID, "Ana Pérez", "PROTEGID", "Ciencias Administrativas", "Firma del docente"]) {
      expect(sent(), forbidden).not.toContain(forbidden)
    }
    for (const variable of SYSTEM_VARIABLES) expect(sent(), variable).not.toContain(variable)
    expect(gateway.toolResults(1)[0]).toContain("[dato del sistema]")
    expect(JSON.parse(gateway.toolResults(1)[0])).toMatchObject({ claves_no_disponibles: 1 })
  })

  it.each([
    ["the reading permission is removed", () => void world.allowed.delete("objetivo_general")],
    ["a condition hides the field", () => {
      teacherWrites(world, "nombre_campus", docOf(para({ type: "response", attrs: { kind: "una", options: [{ const: "o1", title: "Sí" }], value: null, id: "control" } })))
      world.template.definition.field_conditions = { objetivo_general: { response: "control", options: ["o1"] } }
    }],
  ])("applies the current rules when it runs: after %s the field is not sent", async (_case, change) => {
    script(read("objetivo_general", "descripcion"), reply("Hecho."))
    const id = asks("Revise el objetivo")
    change()

    await answerTeacherAssistant(id, deps())

    expect(sent()).not.toContain("OBJETIVO-RESERVADO")
    expect(gateway.requests[0].messages.at(-1)!.content).not.toContain("- objetivo_general |")
    expect(answerOf(id).sentFields).toEqual([idOf("descripcion")])
  })

  it.each([
    ["the switch is turned off", () => void (enabled = false)],
    ["the AI has no key", () => void (config = aiConfig({}))],
    ["the teacher is reassigned", () => void world.teachers.set(SYLLABUS_ID, [OTHER_TEACHER])],
    ["the syllabus is sent to review", () => void (world.facts.state = "en_revision")],
    ["the period is paused", () => void (world.facts.processState = "pausado")],
    ["the career call is closed", () => void (world.facts.convocationState = "cerrado")],
    ["the deadline passes", () => void (world.facts.dueOn = "2026-11-26")],
    ["the account is disabled", () => void (active = false)],
    ["the teacher role is removed", () => void (role = "coordinador")],
  ])("never calls the provider when %s before it runs", async (_case, change) => {
    script(reply("No debe llegar."))
    const id = asks("Pedido")
    change()

    await answerTeacherAssistant(id, deps())

    expect(gateway.requests).toEqual([])
    expect(answerOf(id)).toMatchObject({ state: "fallido", errorCode: "no_permitido", content: { texto: "", error: TEACHER_NOT_ALLOWED } })
  })

  it("stops between two calls when the switch is turned off while it works", async () => {
    const steps = scriptedGateway([read("descripcion"), reply("No debe llegar.")])
    gateway = { ...steps, step: async (request) => ((enabled = false), steps.step(request)) }
    const id = asks("Pedido")

    await answerTeacherAssistant(id, deps())

    expect(gateway.requests).toHaveLength(1)
    expect(answerOf(id)).toMatchObject({ state: "fallido", errorCode: "no_permitido" })
  })

  it("stores a provider failure in Spanish, without the detail of the provider", async () => {
    const id = await ask("Pedido", read("descripcion"), new AiProviderError(BUSY, "detalle del proveedor"))

    expect(answerOf(id)).toMatchObject({ state: "fallido", errorCode: BUSY, content: { texto: "", error: "Ahora estoy ocupado. Inténtalo en unos minutos." } })
    expect(JSON.stringify(answerOf(id))).not.toContain("detalle del proveedor")
  })

  it("lets an unexpected error reach the queue, which marks the job as failed", async () => {
    script(new Error("sin base"))
    const id = asks("Pedido")

    await expect(answerTeacherAssistant(id, deps())).rejects.toThrow("sin base")
    await failTeacherAssistant(id, deps())

    expect(answerOf(id)).toMatchObject({ state: "fallido", errorCode: "asistente_fallido" })
  })

  it("does nothing for an answer that is no longer open, so it never calls twice", async () => {
    const id = await ask("Pedido", reply("Primera."))
    script(reply("Segunda."))

    await answerTeacherAssistant(id, deps())

    expect(gateway.requests).toEqual([])
    expect(answerOf(id).content.texto).toBe("Primera.")
  })

  it("leaves alone an answer that was closed while it worked, but notes what it had already paid", async () => {
    const steps = scriptedGateway([reply("Tarde.")])
    const id = asks("Pedido")
    gateway = { ...steps, step: async (request) => (await failTeacherAssistant(id, deps()), steps.step(request)) }

    await answerTeacherAssistant(id, deps())

    expect(answerOf(id)).toMatchObject({ state: "fallido", content: { texto: "" } })
    expect(world.consumption.get(id)).toEqual([expect.objectContaining({ use: "chat", usage: { prompt: 100, completion: 10, cached: 80 } })])
  })

  it("adds up what it paid when it runs again after a crash", async () => {
    const id = asks("Pedido")
    script(read("descripcion"), new Error("se cayó"))
    await expect(answerTeacherAssistant(id, deps())).rejects.toThrow("se cayó")
    script(reply("Listo."))
    await answerTeacherAssistant(id, deps())

    expect(answerOf(id).content.texto).toBe("Listo.")
    expect(world.consumption.get(id)).toEqual([{ use: "chat", model: "guion", times: 1, usage: { prompt: 200, completion: 20, cached: 160 }, usd: expect.closeTo(0.00003696, 9) }])
  })

  it("does not lose the answer when what it cost cannot be noted", async () => {
    const id = asks("Pedido")
    script(reply("Listo."))
    const store = fakeTeacherStore(world)
    const warn = vi.fn()
    await answerTeacherAssistant(id, { ...deps(), warn, store: { ...store, transaction: (work) => store.transaction((tx) => work({ ...tx, saveConsumption: async () => Promise.reject(new Error("sin tabla")) })) } })

    expect(answerOf(id)).toMatchObject({ state: "completado", content: { texto: "Listo." } })
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("No se pudo guardar lo que costó"), { mensaje_ia_id: id, error: "sin tabla" })
  })

  it("marks a failed job without touching a finished answer", async () => {
    const open = asks("Pedido")
    await failTeacherAssistant(open, deps())
    expect(answerOf(open)).toMatchObject({ state: "fallido", errorCode: "asistente_fallido", content: { texto: "", error: "No estoy disponible por ahora. Puedes seguir editando tu sílabo." } })

    const done = await ask("Otro", reply("Listo."))
    await failTeacherAssistant(done, deps())
    expect(answerOf(done)).toMatchObject({ state: "completado", content: { texto: "Listo." } })
  })
})

describe("content that stops being readable never returns to the provider", () => {
  const quoting = () => ask("Resuma el objetivo", read("objetivo_general"), reply(`El objetivo dice: ${OBJECTIVE}\n\n**Objetivo general**\n\nNuevo ${OBJECTIVE}`))

  it("is sent again while the field stays readable", async () => {
    await quoting()

    await ask("Más corto", reply("Hecho."))

    expect(gateway.requests[0].messages.map((message) => message.role)).toEqual(["user", "assistant", "user"])
    expect(sent()).toContain("OBJETIVO-RESERVADO")
  })

  it("neither through earlier answers nor through the texts they suggested after the permission is removed", async () => {
    await quoting()
    world.allowed.delete("objetivo_general")

    await ask("Más corto", reply("Hecho."))

    expect(gateway.requests[0].messages).toHaveLength(1)
    expect(sent()).not.toContain("OBJETIVO-RESERVADO")
  })

  it("nor through a later answer that only saw it in the conversation", async () => {
    await quoting()
    const second = await ask("Repítalo", reply(`Repito: ${OBJECTIVE}`))
    expect(answerOf(second).sentFields).toEqual([idOf("objetivo_general")])
    world.allowed.delete("objetivo_general")

    await ask("Otra cosa", reply("Hecho."))

    expect(gateway.requests[0].messages).toHaveLength(1)
    expect(sent()).not.toContain("OBJETIVO-RESERVADO")
  })

  it("keeps the turns that never saw that field", async () => {
    await ask("Describa", read("descripcion"), reply("Sobre la descripción."))
    await quoting()
    world.allowed.delete("objetivo_general")

    await ask("Siga", reply("Hecho."))

    expect(gateway.requests[0].messages.map((message) => message.content)).toContain("Sobre la descripción.")
  })

  it("sends at most the six latest completed turns and none that failed", async () => {
    for (let turn = 1; turn <= 8; turn++) await ask(`Pedido ${turn}`, reply(`Respuesta ${turn}.`))
    const failed = asks("Pedido fallido")
    await failTeacherAssistant(failed, deps())

    await ask("Final", reply("Hecho."))

    const earlier = gateway.requests[0].messages.slice(0, -1).filter((message) => message.role === "user").map((message) => message.content)
    expect(earlier).toEqual(["Pedido 3", "Pedido 4", "Pedido 5", "Pedido 6", "Pedido 7", "Pedido 8"])
  })
})

describe("conversations of two teachers", () => {
  it("never mix, also after the syllabus is reassigned", async () => {
    await ask("PEDIDO-DEL-PRIMERO", read("objetivo_general"), reply("RESPUESTA-DEL-PRIMERO\n\n**Objetivo general**\n\nPROPUESTA-DEL-PRIMERO"))
    world.teachers.set(SYLLABUS_ID, [OTHER_TEACHER])
    script(reply("Hola."))
    const id = asks("Pedido del segundo", OTHER_TEACHER)

    await answerTeacherAssistant(id, deps())

    expect(gateway.requests[0].messages).toHaveLength(1)
    expect(sent()).not.toContain("DEL-PRIMERO")
    expect(gateway.requests[0].userTag).toBe(userTag(OTHER_TEACHER, "clave-de-prueba", "doc"))
    expect(world.messages.filter((message) => message.role === "asistente").map((message) => [message.userId, message.state])).toEqual([
      [TEACHER, "completado"],
      [OTHER_TEACHER, "completado"],
    ])
  })
})
