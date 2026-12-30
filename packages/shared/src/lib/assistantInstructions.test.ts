import { describe, expect, it } from "vitest"
import { ALL_INSTRUCTION_PARTS, assistantInstructionsFrom, changedInstructions, DEFAULT_INSTRUCTIONS, DOCUMENT_PARTS, INSTRUCTION_MAX, INSTRUCTION_PARTS, instructionFailures } from "./assistantInstructions"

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
    expect(DEFAULT_INSTRUCTIONS.ejemplos.match(/<ejemplo>/g)).toHaveLength(5)
    expect(DEFAULT_INSTRUCTIONS.ejemplos.match(/<\/ejemplo>/g)).toHaveLength(5)
  })

  it("have three more for the reader of the documents: what it keeps, which tables it copies and what it leaves out", () => {
    expect(DOCUMENT_PARTS.map(({ nombre }) => nombre)).toEqual(["Datos por extraer", "Tablas por extraer", "Contenido excluido"])
    expect(ALL_INSTRUCTION_PARTS.map(({ clave }) => clave).sort()).toEqual(Object.keys(DEFAULT_INSTRUCTIONS).sort())
    for (const { clave, ayuda } of DOCUMENT_PARTS) {
      expect(DEFAULT_INSTRUCTIONS[clave], clave).toMatch(/^La?[os]? .+\.$/)
      expect(ayuda, clave).toContain("los documentos nuevos")
    }
    expect(changedInstructions({ ...DEFAULT_INSTRUCTIONS, ficha_tablas: "" })).toEqual({ ficha_tablas: "" })
    expect(instructionFailures({ ficha_datos: "x".repeat(INSTRUCTION_MAX + 1) })).toEqual([`«Datos por extraer» admite hasta ${INSTRUCTION_MAX} caracteres.`])
  })

  it("tell the assistant to choose the documents by title and topic, look at their index first and read only the pages it needs", () => {
    const documentStep = DEFAULT_INSTRUCTIONS.trabajo.split("\n").find((line) => line.startsWith("3. "))!
    expect(documentStep).toContain("Elige por su título y de qué trata cada uno")
    expect(documentStep).toContain("mira primero su índice con ver_indice_documentos")
    expect(documentStep).toContain("lee con leer_documento solo las páginas que necesites")
    expect(DEFAULT_INSTRUCTIONS.trabajo).toContain("Si en esta conversación ya leíste el dato")
    for (const tool of ["buscar_en_documentos", "leer_paginas_documento", "ver_indice_documento", "ver_fichas", "ver_tablas", "leer_documentos", "buscar_en_internet", "leer_pagina"]) expect(JSON.stringify(DEFAULT_INSTRUCTIONS)).not.toMatch(new RegExp(`\\b${tool}\\b`))
    expect(DEFAULT_INSTRUCTIONS.trabajo).toContain("Termina siempre con responder_docente:")
  })

  it("tell the assistant to use the documents before suggesting what they regulate, not to repeat a useless reading and to give both sides of a contradiction", () => {
    expect(DEFAULT_INSTRUCTIONS.trabajo).toContain("antes de sugerir un texto nuevo para un campo cuyo tema trate alguno de ellos")
    expect(DEFAULT_INSTRUCTIONS.trabajo).toContain("no leas otra vez el mismo documento con otras palabras")
    expect(DEFAULT_INSTRUCTIONS.trabajo).toContain("da las dos con su página")
    expect(DEFAULT_INSTRUCTIONS.trabajo).toContain("La malla de leer_malla es la que vale para el sílabo")
  })

  it("tell the assistant that a summary is not the whole text: it opens the document before saying that something is not there", () => {
    expect(DEFAULT_INSTRUCTIONS.trabajo).toContain("El resumen no es todo el texto")
    expect(DEFAULT_INSTRUCTIONS.trabajo).toMatch(/Si calculas algo con una regla de un documento.+redondeo.+el valor más bajo que llega ya redondeado/u)
    expect(DEFAULT_INSTRUCTIONS.trabajo).toContain("Nunca digas que un documento no trae algo sin haberlo abierto así")
    expect(DEFAULT_INSTRUCTIONS.trabajo).toContain("aunque no vaya en el sílabo")
  })

  it("say which way a prerequisite goes and what «esa» means in a question that follows another", () => {
    expect(DEFAULT_INSTRUCTIONS.trabajo).toContain("«¿Qué asignaturas tiene como prerrequisito?» pregunta por las que se aprueban antes de ella, no por las que dependen de ella")
    expect(DEFAULT_INSTRUCTIONS.trabajo).toContain("«esa» es la que acabas de nombrar en tu respuesta, no la del sílabo")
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

  it("summarize the rules a teacher applies to the students and the platforms, and leave out only what no teacher asks", () => {
    for (const asked of ["recalificación", "actas", "retiros", "arrastre", "plataformas", "laboratorios"]) {
      expect(DEFAULT_INSTRUCTIONS.ficha_datos).toContain(asked)
      expect(DEFAULT_INSTRUCTIONS.ficha_omitir).not.toContain(asked)
    }
    expect(DEFAULT_INSTRUCTIONS.ficha_omitir).toContain("presupuesto")
  })

  it("name the tools as they are called today, also in what Administration saved before", () => {
    expect(assistantInstructionsFrom({ trabajo: "Mira el índice con ver_indice_documento y elige." }).trabajo).toBe("Mira el índice con ver_indice_documentos y elige.")
    const earlier = "Mira ver_fichas y ver_tablas, abre con leer_documentos, busca con buscar_en_internet, lee con leer_pagina y termina con responder: ya."
    const today = "Mira ver_indice_documentos y leer_documento, abre con leer_documento, busca con buscar_en_sitios_confiables, lee con leer_sitio_web y termina con responder_docente: ya."
    expect(assistantInstructionsFrom({ trabajo: earlier }).trabajo).toBe(today)
    expect(assistantInstructionsFrom({ trabajo: today }).trabajo).toBe(today)
  })

  it("allow short tables, now that the panel draws them, also in what Administration saved when it could not", () => {
    expect(DEFAULT_INSTRUCTIONS.formato).toContain("negritas con **texto** y tablas. No uses HTML ni títulos con «#».")
    expect(DEFAULT_INSTRUCTIONS.formato).toContain("cuatro columnas como mucho")
    expect(DEFAULT_INSTRUCTIONS.recomendar).toContain("si son datos cortos, muéstralos en una tabla con esas mismas columnas")
    expect(DEFAULT_INSTRUCTIONS.ejemplos).toContain("| Unidad | Docencia | Práctica |\n|---|---|---|\n")

    const before = "- El panel muestra Markdown sencillo: listas con «- » o «1. » y negritas con **texto**. No uses HTML, tablas ni títulos con «#»: el panel no los dibuja y se verían como símbolos sueltos."
    const { formato } = assistantInstructionsFrom({ formato: `- Trata al docente de tú.\n${before}\n- Sé breve.` })
    expect(formato).toMatch(/^- Trata al docente de tú\.\n- El panel muestra Markdown: [^\n]+\n- Usa una tabla solo para datos cortos[^\n]+\n- Sé breve\.$/)
    expect(formato).not.toContain("no los dibuja")
  })

  it("have the assistant speak to the teacher as «tú» and about itself in first person, also in what Administration saved before", () => {
    expect(DEFAULT_INSTRUCTIONS.formato).toContain("Trata al docente de tú, nunca de usted")
    expect(DEFAULT_INSTRUCTIONS.formato).toContain("cuenta lo que haces en primera persona")
    expect(DEFAULT_INSTRUCTIONS.formato).toContain("los textos que sugieras para el sílabo son impersonales")
    expect(DEFAULT_INSTRUCTIONS.ejemplos).not.toMatch(/\bLe sugiero\b/)

    const { formato } = assistantInstructionsFrom({ formato: "- Escribe tu respuesta en «mensaje», en español, claro y directo, y trata al docente de usted.\n- Sé breve." })
    expect(formato).toMatch(/^- Escribe tu respuesta en «mensaje»[^\n]+Trata al docente de tú[^\n]+\n[^\n]+\n- Sé breve\.$/)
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
