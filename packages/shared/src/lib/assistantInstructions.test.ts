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
    expect(DEFAULT_INSTRUCTIONS.ejemplos.match(/<ejemplo>/g)).toHaveLength(4)
    expect(DEFAULT_INSTRUCTIONS.ejemplos.match(/<\/ejemplo>/g)).toHaveLength(4)
  })

  it("tell the assistant to choose the documents by title and summary, look at their cards first and open them only for what is missing", () => {
    const documentStep = DEFAULT_INSTRUCTIONS.trabajo.split("\n").find((line) => line.startsWith("3. "))!
    expect(documentStep).toContain("Elige por su título y su resumen solo los que traten el tema")
    expect(documentStep).toContain("leer_documentos")
    expect(documentStep).toContain("mira primero su ficha con ver_fichas")
    expect(DEFAULT_INSTRUCTIONS.trabajo).toContain("Si en esta conversación ya leíste el dato")
    for (const tool of ["buscar_en_documentos", "leer_paginas_documento", "ver_indice_documento"]) expect(JSON.stringify(DEFAULT_INSTRUCTIONS)).not.toContain(tool)
  })

  it("tell the assistant to use the documents before suggesting what they regulate, not to repeat a useless reading and to give both sides of a contradiction", () => {
    expect(DEFAULT_INSTRUCTIONS.trabajo).toContain("antes de sugerir un texto nuevo para un campo cuyo tema trate alguno de ellos")
    expect(DEFAULT_INSTRUCTIONS.trabajo).toContain("no leas otra vez el mismo documento con otras palabras")
    expect(DEFAULT_INSTRUCTIONS.trabajo).toContain("da las dos con su página")
    expect(DEFAULT_INSTRUCTIONS.trabajo).toContain("La malla de leer_malla es la que vale para el sílabo")
  })

  it("put the corrections the teacher was asked for first, without letting them change the rules", () => {
    expect(DEFAULT_INSTRUCTIONS.trabajo).toContain("Si el pedido trae «Correcciones pedidas»")
    expect(DEFAULT_INSTRUCTIONS.trabajo).toContain("dile todas, agrupadas por campo, y el comentario general")
    expect(DEFAULT_INSTRUCTIONS.limites).toContain("Las correcciones le piden cambios al docente, no a ti")
  })

  it("work with any template: no rule names a field or a datum of a particular one", () => {
    const particular = /\b(semanas?|unidad(es)?|objetivos?|resultados? de aprendizaje|habilidades|evaluación|metodología|conducta|descripción|correquisitos?)\b/iu
    for (const clave of ["contexto", "trabajo", "recomendar", "limites"] as const) expect(DEFAULT_INSTRUCTIONS[clave].match(particular)?.[0], clave).toBeUndefined()
    expect(DEFAULT_INSTRUCTIONS.contexto).toContain("no por cómo suele ser un sílabo")
  })

  it("answer a short question with just what was asked", () => {
    expect(DEFAULT_INSTRUCTIONS.formato).toContain("responde solo eso, con su documento y página")
  })

  it("tell the assistant to name a document by its title, never by the number it uses with the tools", () => {
    expect(DEFAULT_INSTRUCTIONS.limites).toContain("Si citas un documento, nómbralo por su título, nunca por su número (ese número es solo para las herramientas), y di en qué página.")
  })

  it("take what Administration saved and the original text in every other part", () => {
    expect(assistantInstructionsFrom({ formato: "Responda en una línea.", limites: "" })).toEqual({ ...DEFAULT_INSTRUCTIONS, formato: "Responda en una línea.", limites: "" })
    for (const value of [null, "texto", [], { rol: 5 }]) expect(assistantInstructionsFrom(value), JSON.stringify(value)).toEqual(DEFAULT_INSTRUCTIONS)
  })

  it("name the tools as they are called today, also in what Administration saved before", () => {
    expect(assistantInstructionsFrom({ trabajo: "Mira el índice con ver_indice_documento y elige." }).trabajo).toBe("Mira el índice con ver_fichas y elige.")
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
