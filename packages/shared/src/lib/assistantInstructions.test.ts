import { describe, expect, it } from "vitest"
import { assistantInstructionsFrom, changedInstructions, DEFAULT_INSTRUCTIONS, INSTRUCTION_MAX, INSTRUCTION_PARTS, instructionFailures } from "./assistantInstructions"

describe("the instructions of the teacher assistant", () => {
  it("come in seven parts, in the order the providers recommend, each with its tag, its help and the original text", () => {
    expect(INSTRUCTION_PARTS.map(({ nombre, etiqueta }) => `${nombre} <${etiqueta}>`)).toEqual([
      "Rol y objetivo <rol_y_objetivo>",
      "Contexto <contexto>",
      "Cómo trabajar <como_trabajar>",
      "Qué recomendar <que_recomendar>",
      "Límites y seguridad <limites_y_seguridad>",
      "Formato de la respuesta <formato_de_la_respuesta>",
      "Ejemplos <ejemplos>",
    ])
    for (const { clave, nombre, ayuda } of INSTRUCTION_PARTS) {
      expect(ayuda, clave).not.toBe("")
      expect(DEFAULT_INSTRUCTIONS[clave].startsWith(nombre), clave).toBe(false)
    }
    expect(DEFAULT_INSTRUCTIONS.rol).toMatch(/^Eres el asistente del docente/)
    expect(DEFAULT_INSTRUCTIONS.ejemplos.match(/<ejemplo>/g)).toHaveLength(3)
    expect(DEFAULT_INSTRUCTIONS.ejemplos.match(/<\/ejemplo>/g)).toHaveLength(3)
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
    expect(instructionFailures({ formato: "x".repeat(INSTRUCTION_MAX + 1), rol: 5 })).toEqual(["«Rol y objetivo» debe ser un texto.", `«Formato de la respuesta» admite hasta ${INSTRUCTION_MAX} caracteres.`])
    expect(instructionFailures("texto")).toEqual(["Las instrucciones no son válidas."])
  })
})
