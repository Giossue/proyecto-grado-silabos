// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest"
import golden from "../http/__fixtures__/laravel-golden.json"
import { apiRequest, fakeDeps, loggedInAttributes, makeAssignment, makeUser, NOW, sessionCookie, sessionPayload, type FakeWorld } from "../auth/testing"
import { AiProviderError, BUSY, type AiAgentGateway, type AiAgentRequest } from "../ai/gateway"
import { PROPOSE_TOOL } from "../ai/optionBankProposer"
import type { StorageWriter } from "../http/storageWriter"
import { createRateLimiter } from "../http/throttle"
import {
  AI_NOT_READY,
  failOptionBankProposal,
  PROPOSAL_RUNNING_ALREADY,
  REQUEST_REQUIRED,
  REQUEST_TOO_LONG,
  runOptionBankProposal,
  showOptionBankProposal,
  SOURCE_REQUIRED,
  storeOptionBankProposal,
  TOO_MANY_DOCUMENTS,
  UNKNOWN_DOCUMENT,
  type OptionBankProposalDeps,
  type ProposalJobDeps,
} from "./optionBankProposal"
import { PROPOSAL_DONE, PROPOSAL_FAILED, PROPOSAL_PENDING, type OptionBankProposalStore, type ProposalChange, type ProposalRecord } from "./optionBankProposalStore"

const SESSION_ID = golden.sessionId
const cookie = `${golden.cookieName}=${encodeURIComponent(sessionCookie(SESSION_ID))}`
const CAREER = "01a1c5bc-79ca-7331-8f0f-66d63f61c699"
const OTHER = "01a1c5bc-79ce-710d-bc0a-31ddfa3fcff9"
const DOC = "0d000000-0000-4000-8000-000000000001"
const SCANNED = "0d000000-0000-4000-8000-000000000002"
const FOREIGN_DOC = "0d000000-0000-4000-8000-000000000009"
const PATH = "/api/v1/coordination/option-bank/proposals"
const TARGETS = [
  { id: "habilidades", label: "Habilidades blandas", group: "5. Habilidades blandas" },
  { id: "metodos", label: "7.1 Métodos", group: "7. Metodología" },
]
const SUBJECTS = [{ id: "0f000000-0000-4000-8000-000000000001", code: "SW-B1-002", name: "Álgebra Lineal", cycle: 1, malla: "SW-2024" }]
const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n")

let world: FakeWorld
let records: Map<string, ProposalRecord>
let documents: { id: string; careerId: string; title: string; text: string }[]
let files: Map<string, Buffer>
let blocked: string | null
let ready: boolean
let ids: number
let dispatched: string[]
let warnings: string[]

const store = (): OptionBankProposalStore => {
  const tx = {
    lockProposal: async (id: string) => records.get(id) ?? null,
    updateProposal: async (id: string, change: ProposalChange) => {
      const record = records.get(id)
      if (record) records.set(id, { ...record, state: change.state, content: change.content, errorCode: change.errorCode })
    },
  }
  return {
    ...tx,
    transaction: (work) => work(tx),
    careerActive: async (id) => id === CAREER || id === OTHER,
    careerName: async () => "Software",
    ownDocuments: async (careerId, wanted) => documents.filter((document) => document.careerId === careerId && wanted.includes(document.id)).map((document) => document.id),
    openProposal: async (userId, careerId) => [...records.values()].find((record) => record.userId === userId && record.careerId === careerId && record.state === PROPOSAL_PENDING)?.id ?? null,
    create: async ({ answerId, userId, careerId, input }) => {
      records.set(answerId, { id: answerId, userId, careerId, state: PROPOSAL_PENDING, content: {}, errorCode: null, input })
    },
    proposal: async (id) => records.get(id) ?? null,
    documentTexts: async (careerId, wanted) => documents.filter((document) => document.careerId === careerId && wanted.includes(document.id)).map(({ id, title, text }) => ({ id, title, text })),
  }
}

const storage = (): StorageWriter =>
  ({
    put: async (_disk: string, path: string, content: Buffer | string) => void files.set(path, Buffer.from(content)),
    get: async (_disk: string, path: string) => files.get(path) ?? Buffer.alloc(0),
    deleteDirectory: async (_disk: string, directory: string) => {
      for (const path of [...files.keys()]) if (path.startsWith(`${directory}/`)) files.delete(path)
    },
  }) as unknown as StorageWriter

let limiter = createRateLimiter()

const deps = (): OptionBankProposalDeps => ({
  bridge: fakeDeps(world),
  store: store(),
  targets: async () => TARGETS,
  subjects: async () => SUBJECTS,
  careerBlock: async () => blocked,
  aiReady: () => ready,
  storage: storage(),
  limiter,
  newId: () => `0a000000-0000-4000-8000-${String(++ids).padStart(12, "0")}`,
  dispatch: async (id) => void dispatched.push(id),
  maxPostSize: 50 * 1024 * 1024,
})

function gateway(answer: (request: AiAgentRequest) => ReturnType<AiAgentGateway["step"]>): AiAgentGateway & { requests: AiAgentRequest[] } {
  const requests: AiAgentRequest[] = []
  return { requests, version: () => "fake", step: (request) => (requests.push(request), answer(request)) }
}

const proposed = (args: unknown) => ({ gatewayVersion: "fake", content: null, toolCalls: [{ id: "c", name: PROPOSE_TOOL, arguments: args as never, rawArguments: "" }], usage: { prompt: 0, completion: 0, cached: 0 } })

const jobDeps = (ai: AiAgentGateway, more: Partial<ProposalJobDeps> = {}): ProposalJobDeps => ({
  store: store(),
  targets: async () => TARGETS,
  subjects: async () => SUBJECTS,
  optionBank: async () => [{ id: "o1", name: "Valores", options: ["Respeto"], targets: [], cycles: [], subjects: [] }],
  storage: storage(),
  readPdf: async () => ({ pages: ["Texto del archivo subido."], ocrPages: [], ocrFailed: [] }),
  readSpreadsheet: async () => ["Hoja"],
  converterEnabled: () => true,
  convertFile: async () => PDF,
  gateway: () => ai,
  appKey: () => "clave",
  now: () => NOW,
  warn: (message) => void warnings.push(message),
  ...more,
})

function asRole(role: string, careerId: string | null = CAREER) {
  world.assignments = [makeAssignment({ role, careerId })]
}

function propose(fields: Record<string, string | string[]>, file: { name: string; content: Buffer } | null = null): Request {
  const form = new FormData()
  for (const [key, value] of Object.entries({ request: "valores", ...fields })) for (const item of Array.isArray(value) ? value : [value]) form.append(key, item)
  if (file !== null) form.append("file", new File([new Uint8Array(file.content)], file.name))
  return new Request(apiRequest(PATH, { cookie, method: "POST", headers: { "x-csrf-token": golden.csrfToken } }), { body: form })
}

const show = (id: string) => apiRequest(`${PATH}/${id}`, { cookie })

async function read(response: Response): Promise<{ status: number; json: Record<string, unknown> }> {
  return { status: response.status, json: (await response.json()) as Record<string, unknown> }
}

beforeEach(() => {
  world = {
    sessions: new Map([[SESSION_ID, { payload: sessionPayload(loggedInAttributes()), lastActivity: NOW - 60 }]]),
    users: [makeUser()],
    assignments: [],
  }
  records = new Map()
  documents = [
    { id: DOC, careerId: CAREER, title: "Proyecto de carrera", text: "El egresado trabaja en equipo." },
    { id: SCANNED, careerId: CAREER, title: "Escaneado", text: "" },
    { id: FOREIGN_DOC, careerId: OTHER, title: "Ajeno", text: "Otra carrera." },
  ]
  files = new Map()
  blocked = null
  ready = true
  ids = Math.floor(Math.random() * 1e9)
  dispatched = []
  warnings = []
  limiter = createRateLimiter()
})

describe("POST /api/v1/coordination/option-bank/proposals", () => {
  it("saves the request with its documents and wish, queues the job and answers 202 with the pending proposal", async () => {
    asRole("coordinador")
    const { status, json } = await read(await storeOptionBankProposal(propose({ "documents[]": [DOC, DOC], request: "  habilidades blandas  " }), deps()))

    expect(status).toBe(202)
    const proposal = json.proposal as { id: string }
    expect(json).toEqual({ proposal: { id: proposal.id, state: "pendiente", groups: [], error: null } })
    expect(dispatched).toEqual([proposal.id])
    expect(records.get(proposal.id)).toMatchObject({ careerId: CAREER, state: PROPOSAL_PENDING, input: { documents: [DOC], file: null, request: "habilidades blandas" } })
  })

  it("keeps an uploaded file apart, under the proposal, without making it a support document", async () => {
    asRole("coordinador")
    const { status, json } = await read(await storeOptionBankProposal(propose({}, { name: "Perfil.pdf", content: PDF }), deps()))

    expect(status).toBe(202)
    const id = (json.proposal as { id: string }).id
    const path = `propuestas-banco/${CAREER}/${id}/original.pdf`
    expect(records.get(id)?.input.file).toEqual({ name: "Perfil.pdf", path, extension: "pdf" })
    expect(files.has(path)).toBe(true)
  })

  it.each([
    [{}, null, { documents: [SOURCE_REQUIRED] }],
    [{ "documents[]": [FOREIGN_DOC] }, null, { documents: [UNKNOWN_DOCUMENT] }],
    [{ "documents[]": ["no-es-uuid"] }, null, { documents: [UNKNOWN_DOCUMENT] }],
    [{ "documents[]": Array.from({ length: 11 }, (_, index) => `0d000000-0000-4000-8000-${String(index).padStart(12, "0")}`) }, null, { documents: [TOO_MANY_DOCUMENTS] }],
    [{ "documents[]": [DOC], request: "x".repeat(501) }, null, { request: [REQUEST_TOO_LONG] }],
    [{ "documents[]": [DOC], request: "   " }, null, { request: [REQUEST_REQUIRED] }],
    [{}, { name: "virus.exe", content: Buffer.from("MZ") }, { file: ["Use un PDF, Word o Excel."] }],
  ] as const)("rejects %j with Spanish messages and queues nothing", async (fields, file, errors) => {
    asRole("coordinador")
    const { status, json } = await read(await storeOptionBankProposal(propose(fields as Record<string, string | string[]>, file), deps()))

    expect(status).toBe(422)
    expect(json.errors).toEqual(errors)
    expect(dispatched).toEqual([])
    expect(records.size).toBe(0)
  })

  it("does not start a second proposal while one is running", async () => {
    asRole("coordinador")
    await storeOptionBankProposal(propose({ "documents[]": [DOC] }), deps())
    const { status, json } = await read(await storeOptionBankProposal(propose({ "documents[]": [DOC] }), deps()))

    expect(status).toBe(422)
    expect(json.errors).toEqual({ proposal: [PROPOSAL_RUNNING_ALREADY] })
  })

  it("says when the AI is not configured, and refuses a finished process", async () => {
    asRole("coordinador")
    ready = false
    expect((await read(await storeOptionBankProposal(propose({ "documents[]": [DOC] }), deps()))).json.errors).toEqual({ proposal: [AI_NOT_READY] })
    ready = true
    blocked = "El proyecto de carrera no se puede editar con el proceso de sílabos finalizado."
    expect((await read(await storeOptionBankProposal(propose({ "documents[]": [DOC] }), deps()))).json.errors).toEqual({ process: [blocked] })
    expect(dispatched).toEqual([])
  })

  it.each([["administrador", null], ["docente", CAREER]] as const)("answers 403 to %s", async (role, career) => {
    asRole(role, career)
    expect((await storeOptionBankProposal(propose({ "documents[]": [DOC] }), deps())).status).toBe(403)
  })

  it("allows 10 proposals an hour per person", async () => {
    asRole("coordinador")
    const fresh = deps()
    for (let index = 0; index < 10; index++) expect((await storeOptionBankProposal(propose({}), fresh)).status).toBe(422)
    expect((await storeOptionBankProposal(propose({}), fresh)).status).toBe(429)
  })

  it("marks the proposal failed when the job cannot be queued", async () => {
    asRole("coordinador")
    const failing = { ...deps(), dispatch: async () => Promise.reject(new Error("redis")) }
    const id = ((await read(await storeOptionBankProposal(propose({ "documents[]": [DOC] }), failing))).json.proposal as { id: string }).id

    expect(records.get(id)).toMatchObject({ state: PROPOSAL_FAILED, errorCode: "no_disponible" })
  })
})

describe("GET /api/v1/coordination/option-bank/proposals/{proposal}", () => {
  const saved = (state: string, content: Record<string, unknown>, errorCode: string | null = null, userId = makeUser().id, careerId = CAREER) => {
    const id = `0b000000-0000-4000-8000-${String(records.size + 1).padStart(12, "0")}`
    records.set(id, { id, userId, careerId, state, content, errorCode, input: { documents: [DOC], file: null, request: "" } })
    return id
  }

  it("shows the ready groups with only the fields that are still in the template", async () => {
    asRole("coordinador")
    const id = saved(PROPOSAL_DONE, { grupos: [{ nombre: "Habilidades", opciones: ["Trabajo en equipo"], campos: ["habilidades", "ya_no_esta"], ciclos: [1, 5], materias: ["SW-B1-002", "BORRADA"] }] })

    expect(await read(await showOptionBankProposal(show(id), id, deps()))).toEqual({
      status: 200,
      json: { proposal: { id, state: "lista", groups: [{ name: "Habilidades", options: ["Trabajo en equipo"], targets: ["habilidades"], cycles: [1], subjects: [SUBJECTS[0]!.id] }], error: null } },
    })
  })

  it("shows a failed proposal with its Spanish message", async () => {
    asRole("coordinador")
    const id = saved(PROPOSAL_FAILED, {}, BUSY)

    expect((await read(await showOptionBankProposal(show(id), id, deps()))).json.proposal).toMatchObject({ state: "fallida", error: "La IA está ocupada. Inténtelo en unos minutos." })
  })

  it("answers 404 for another person's or another career's proposal and for a bad id", async () => {
    asRole("coordinador")
    const foreign = saved(PROPOSAL_DONE, {}, null, "0c000000-0000-4000-8000-000000000001")
    const otherCareer = saved(PROPOSAL_DONE, {}, null, makeUser().id, OTHER)

    for (const id of [foreign, otherCareer, "nada"]) expect((await showOptionBankProposal(show(id), id, deps())).status).toBe(404)
  })
})

describe("ProposeOptionBankJob", () => {
  const pending = (input: Partial<ProposalRecord["input"]> = {}) => {
    const id = "0e000000-0000-4000-8000-000000000001"
    records.set(id, { id, userId: makeUser().id, careerId: CAREER, state: PROPOSAL_PENDING, content: {}, errorCode: null, input: { documents: [DOC], file: null, request: "valores", ...input } })
    return id
  }

  it("reads the documents and the uploaded file, asks the AI and saves the clean groups, then deletes the file", async () => {
    const path = `propuestas-banco/${CAREER}/p/original.docx`
    files.set(path, Buffer.from("word"))
    const id = pending({ file: { name: "Perfil.docx", path, extension: "docx" } })
    const ai = gateway(async () => proposed({ grupos: [{ nombre: "Habilidades", opciones: ["Trabajo en equipo"], campos: ["habilidades", "no_existe"], ciclos: [1], materias: ["SW-B1-002"] }] }))

    await runOptionBankProposal(id, jobDeps(ai))

    expect(records.get(id)).toMatchObject({ state: PROPOSAL_DONE, content: { grupos: [{ nombre: "Habilidades", opciones: ["Trabajo en equipo"], campos: ["habilidades"], ciclos: [1], materias: ["SW-B1-002"] }] } })
    const message = String(ai.requests[0]!.messages[0]!.content)
    for (const part of ["### Proyecto de carrera\nEl egresado trabaja en equipo.", "### Perfil.docx\nTexto del archivo subido.", "Indicaciones de Coordinación: valores", "ya existen en el banco: Valores"]) expect(message).toContain(part)
    expect(files.has(path)).toBe(false)
  })

  it("fails with «sin_texto» when nothing could be read, without calling the AI", async () => {
    const id = pending({ documents: [SCANNED] })
    const ai = gateway(async () => proposed({ grupos: [] }))

    await runOptionBankProposal(id, jobDeps(ai))

    expect(records.get(id)).toMatchObject({ state: PROPOSAL_FAILED, errorCode: "sin_texto" })
    expect(ai.requests).toHaveLength(0)
  })

  it("saves the provider failure and still deletes the file", async () => {
    const path = `propuestas-banco/${CAREER}/p/original.pdf`
    files.set(path, PDF)
    const id = pending({ file: { name: "a.pdf", path, extension: "pdf" } })

    await runOptionBankProposal(id, jobDeps(gateway(() => Promise.reject(new AiProviderError(BUSY, "ocupado")))))

    expect(records.get(id)).toMatchObject({ state: PROPOSAL_FAILED, errorCode: BUSY })
    expect(files.has(path)).toBe(false)
  })

  it("keeps going with the documents when the uploaded file cannot be read", async () => {
    const path = `propuestas-banco/${CAREER}/p/original.pdf`
    files.set(path, PDF)
    const id = pending({ file: { name: "roto.pdf", path, extension: "pdf" } })
    const ai = gateway(async () => proposed({ grupos: [{ nombre: "Valores", opciones: ["Respeto"], campos: [] }] }))

    await runOptionBankProposal(id, jobDeps(ai, { readPdf: async () => Promise.reject(new Error("pdf roto")) }))

    expect(records.get(id)?.state).toBe(PROPOSAL_DONE)
    expect(warnings).toEqual(["No se pudo leer el archivo de la propuesta del banco de opciones."])
  })

  it("does nothing with a proposal that is no longer pending, and the failed hook closes an open one", async () => {
    const id = pending()
    records.set(id, { ...records.get(id)!, state: PROPOSAL_DONE })
    const ai = gateway(async () => proposed({ grupos: [] }))
    await runOptionBankProposal(id, jobDeps(ai))
    expect(ai.requests).toHaveLength(0)

    records.set(id, { ...records.get(id)!, state: PROPOSAL_PENDING })
    await failOptionBankProposal(id, jobDeps(ai))
    expect(records.get(id)).toMatchObject({ state: PROPOSAL_FAILED, errorCode: "no_disponible" })
  })
})
