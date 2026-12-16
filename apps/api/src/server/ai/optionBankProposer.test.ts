// @vitest-environment node
import { describe, expect, it } from "vitest"
import { AiContractException, AiProviderError, BUSY, INVALID_KEY, type AiAgentGateway, type AiAgentRequest } from "./gateway"
import {
  AI_BUSY,
  AI_UNAVAILABLE,
  cleanGroups,
  INVALID_ANSWER,
  MAX_GROUPS,
  MAX_SOURCE_CHARACTERS,
  NO_GROUPS,
  NO_TEXT,
  PROPOSE_TOOL,
  proposeGroups,
  ProposalFailure,
  sourceText,
  storedGroups,
  type ProposalPrompt,
} from "./optionBankProposer"

const TARGETS = [
  { id: "habilidades", label: "Habilidades blandas", group: "5. Habilidades blandas" },
  { id: "metodos", label: "7.1 Métodos de enseñanza", group: "7. Metodología" },
]

const SUBJECTS = [
  { id: "a1", code: "SW-B1-002", name: "Álgebra Lineal", cycle: 1, malla: "SW-2024" },
  { id: "a2", code: "SW-B2-006", name: "Programación Orientada a Objetos", cycle: 2, malla: "SW-2024" },
  { id: "a3", code: "SW-B2-006", name: "Programación Orientada a Objetos", cycle: 2, malla: "SW-2026" },
]

const PROMPT: ProposalPrompt = {
  career: "Software",
  request: "habilidades blandas",
  sources: [{ title: "Proyecto de carrera", text: "El egresado trabaja en equipo y se comunica con claridad." }],
  targets: TARGETS,
  subjects: SUBJECTS,
  existing: ["Valores"],
}

const step = (args: unknown, name = PROPOSE_TOOL) => ({
  gatewayVersion: "fake",
  content: null,
  toolCalls: [{ id: "c1", name, arguments: args as never, rawArguments: JSON.stringify(args) }],
  usage: { prompt: 0, completion: 0, cached: 0 },
})

function gateway(answer: (request: AiAgentRequest) => ReturnType<AiAgentGateway["step"]>): AiAgentGateway & { requests: AiAgentRequest[] } {
  const requests: AiAgentRequest[] = []
  return {
    requests,
    version: () => "fake",
    step: (request) => {
      requests.push(request)
      return answer(request)
    },
  }
}

const failure = async (promise: Promise<unknown>): Promise<string> => {
  try {
    await promise
  } catch (error) {
    if (error instanceof ProposalFailure) return error.code
    throw error
  }
  throw new Error("no falló")
}

describe("cleanGroups", () => {
  it("trims, drops empty or repeated options and unknown fields, strips list marks and keeps the template order of fields", () => {
    const groups = cleanGroups(
      [
        { nombre: "  Habilidades  blandas ", opciones: ["- Trabajo en equipo", "1. Liderazgo", "Liderazgo", "  ", 3], campos: ["metodos", "no_existe", "habilidades", "metodos"] },
        { nombre: "habilidades blandas", opciones: ["Repetido"], campos: [] },
        { nombre: "", opciones: ["Sin nombre"], campos: [] },
        { nombre: "Sin opciones", opciones: [], campos: [] },
        "no es un grupo",
      ],
      TARGETS,
    )

    expect(groups).toEqual([{ name: "Habilidades blandas", options: ["Trabajo en equipo", "Liderazgo"], targets: ["habilidades", "metodos"], cycles: [], subjects: [] }])
  })

  it("keeps the bank limits: names of 120, options of 1000, 50 options and at most 12 groups", () => {
    const many = Array.from({ length: 20 }, (_, index) => ({ nombre: `Grupo ${index}`, opciones: ["Una"], campos: [] }))
    const [first] = cleanGroups([{ nombre: "n".repeat(200), opciones: ["o".repeat(1200), ...Array.from({ length: 60 }, (_, index) => `Opción ${index}`)], campos: [] }], TARGETS)

    expect([...first!.name]).toHaveLength(120)
    expect([...first!.options[0]!]).toHaveLength(1000)
    expect(first!.options).toHaveLength(50)
    expect(cleanGroups(many, TARGETS)).toHaveLength(MAX_GROUPS)
    expect(cleanGroups("nada", TARGETS)).toEqual([])
  })
})

describe("cycles and subjects of a proposed group", () => {
  it("keeps only cycles of the curricula and turns subject codes into every subject with that code", () => {
    const [group] = cleanGroups([{ nombre: "Herramientas", opciones: ["Copilot"], campos: [], ciclos: [2, "1", 9, "x"], materias: ["SW-B2-006", "NO-EXISTE"] }], TARGETS, SUBJECTS)
    expect(group).toMatchObject({ cycles: [1, 2], subjects: ["a2", "a3"] })
  })

  it("stores codes, once each, so the proposal reads the same later", () => {
    expect(storedGroups([{ name: "H", options: ["x"], targets: [], cycles: [1], subjects: ["a2", "a3"] }], SUBJECTS)).toEqual([{ nombre: "H", opciones: ["x"], campos: [], ciclos: [1], materias: ["SW-B2-006"] }])
  })
})

describe("sourceText", () => {
  it("splits the room evenly between the documents that have text and skips the empty ones", () => {
    const text = sourceText([
      { title: "A", text: "a".repeat(MAX_SOURCE_CHARACTERS) },
      { title: "Vacío", text: "   " },
      { title: "B", text: "b".repeat(10) },
    ])

    expect(text).toContain(`### A\n${"a".repeat(MAX_SOURCE_CHARACTERS / 2)}\n\n### B`)
    expect(text).not.toContain("Vacío")
    expect(sourceText([{ title: "Vacío", text: "" }])).toBe("")
  })
})

describe("proposeGroups", () => {
  it("sends one tool whose fields are the template targets, with the request, the fields, the existing groups and the documents", async () => {
    const ai = gateway(async () => step({ grupos: [{ nombre: "Habilidades", opciones: ["Trabajo en equipo"], campos: ["habilidades"] }] }))

    expect(await proposeGroups(ai, PROMPT, "coord-1")).toEqual([{ name: "Habilidades", options: ["Trabajo en equipo"], targets: ["habilidades"], cycles: [], subjects: [] }])
    const [request] = ai.requests
    expect(request!.tools.map((tool) => tool.name)).toEqual([PROPOSE_TOOL])
    expect(JSON.stringify(request!.tools[0]!.parameters)).toContain('"enum":["habilidades","metodos"]')
    expect(request!.userTag).toBe("coord-1")
    const message = String(request!.messages[0]!.content)
    expect(JSON.stringify(request!.tools[0]!.parameters)).toContain('"enum":[1,2]')
    expect(JSON.stringify(request!.tools[0]!.parameters)).toContain('"enum":["SW-B1-002","SW-B2-006"]')
    for (const part of ["- SW-B1-002: Álgebra Lineal (ciclo 1)", "- SW-B2-006: Programación Orientada a Objetos (ciclo 2)"]) expect(message).toContain(part)
    for (const part of ["Carrera: Software", "Indicaciones de Coordinación: habilidades blandas", "- habilidades: Habilidades blandas (5. Habilidades blandas)", "ya existen en el banco: Valores", "### Proyecto de carrera"]) {
      expect(message).toContain(part)
    }
    expect(request!.system).toContain("no invente")
  })

  it("does not call the AI when the documents have no text", async () => {
    const ai = gateway(async () => step({ grupos: [] }))

    expect(await failure(proposeGroups(ai, { ...PROMPT, sources: [{ title: "Escaneado", text: " " }] }, "t"))).toBe(NO_TEXT)
    expect(ai.requests).toHaveLength(0)
  })

  it.each([
    ["a busy provider", () => Promise.reject(new AiProviderError(BUSY, "ocupado")), AI_BUSY],
    ["a wrong key", () => Promise.reject(new AiProviderError(INVALID_KEY, "clave")), AI_UNAVAILABLE],
    ["a broken answer", () => Promise.reject(new AiContractException("mal")), INVALID_ANSWER],
    ["an answer without the tool", async () => step({ grupos: [] }, "otra"), INVALID_ANSWER],
    ["a tool call without arguments", async () => step(null), INVALID_ANSWER],
    ["groups that are all empty", async () => step({ grupos: [{ nombre: "", opciones: [] }] }), NO_GROUPS],
  ] as const)("turns %s into its own failure", async (_case, answer, code) => {
    expect(await failure(proposeGroups(gateway(answer as never), PROMPT, "t"))).toBe(code)
  })
})
