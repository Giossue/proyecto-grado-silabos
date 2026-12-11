import { describe, expect, it } from "vitest"
import { assistantInstructionsFrom, changedInstructions, DEFAULT_INSTRUCTIONS, INSTRUCTION_MAX, INSTRUCTION_PARTS, instructionFailures } from "./assistantInstructions"

describe("the instructions of the teacher assistant", () => {
  it("come in six parts, in order, each with the original text", () => {
    expect(INSTRUCTION_PARTS.map(({ nombre }) => nombre)).toEqual(["Quién es", "Cómo es el sílabo", "Cómo trabajar", "Qué recomendar", "Formato de la respuesta", "Límites"])
    expect(DEFAULT_INSTRUCTIONS.rol).toContain("Eres el asistente del docente")
    expect(DEFAULT_INSTRUCTIONS.limites).toMatch(/^Límites:/)
  })

  it("take what Administration saved and the original text in every other part", () => {
    expect(assistantInstructionsFrom({ formato: "Responda en una línea.", limites: "" })).toEqual({ ...DEFAULT_INSTRUCTIONS, formato: "Responda en una línea.", limites: "" })
    for (const value of [null, "texto", [], { rol: 5 }]) expect(assistantInstructionsFrom(value), JSON.stringify(value)).toEqual(DEFAULT_INSTRUCTIONS)
  })

  it("keep only what differs from the original, an emptied part included", () => {
    expect(changedInstructions({ ...DEFAULT_INSTRUCTIONS, rol: "Eres un tutor.", limites: null })).toEqual({ rol: "Eres un tutor.", limites: "" })
    expect(changedInstructions(DEFAULT_INSTRUCTIONS)).toEqual({})
  })

  it("accept any text up to the limit, naming the part that is too long or not a text", () => {
    expect(instructionFailures({ rol: "", formato: "x".repeat(INSTRUCTION_MAX), limites: null })).toEqual([])
    expect(instructionFailures({ formato: "x".repeat(INSTRUCTION_MAX + 1), rol: 5 })).toEqual(["«Quién es» debe ser un texto.", `«Formato de la respuesta» admite hasta ${INSTRUCTION_MAX} caracteres.`])
    expect(instructionFailures("texto")).toEqual(["Las instrucciones no son válidas."])
  })
})
