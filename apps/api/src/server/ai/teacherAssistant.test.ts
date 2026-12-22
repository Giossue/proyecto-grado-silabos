// @vitest-environment node
import { DEFAULT_INSTRUCTIONS, INSTRUCTION_PARTS } from "@silabos/shared/lib/assistantInstructions"
import { createHmac } from "node:crypto"
import { beforeEach, describe, expect, it } from "vitest"
import type { PhpRecord } from "../configuration/phpValues"
import { STEP_LIMIT, TIME_LIMIT, TOO_MANY_ERRORS, userTag } from "./assistantShared"
import { aiConfig, type AiConfig } from "./config"
import { AiContractException, AiProviderError, NO_BALANCE, type AiAgentGateway, type AiAgentStep } from "./gateway"
import { assistantSnapshot, OMITTED } from "./teacherContext"
import { DocumentReaderUnavailable, READER_CHARACTERS, type DocumentReader, type WholeDocument } from "./documentReader"
import { runTeacherAssistant, teacherHistory, TEACHER_NOT_ALLOWED, type HistoryTurn, type TeacherAssistantDeps, type TeacherOutcome } from "./teacherAssistant"
import { teacherBaselineGateway, teacherGatewayFor, SIMULATED_ANSWER } from "./teacherGateway"
import type { DocumentHit, SupportDocuments } from "./teacherDocuments"
import { teacherSystemPrompt } from "./teacherPrompt"
import { markTeacherChoice } from "../configuration/teacherText"
import { answerSpace, docOf, fieldByKey, line, para, snapshotOf, teacherWorld, teacherWrites, words, type TeacherWorld } from "./teacherTesting"
import { call, calls, resetCallSequence, scriptedGateway, testConfig, type ScriptedGateway } from "./testing"
import { WebPageRefused, WebSearchUnavailable, type WebSearch } from "./webSearch"

let world: TeacherWorld
let config: AiConfig
let clock: number
let gateway: ScriptedGateway

beforeEach(() => {
  world = teacherWorld(["descripcion", "objetivo_general", "unidades"])
  teacherWrites(world, "objetivo_general", docOf(line("Comprender el funcionamiento de las redes.")))
  config = testConfig()
  clock = 1_000_000
  resetCallSequence()
})

function script(steps: (AiAgentStep | Error)[]): ScriptedGateway {
  gateway = scriptedGateway(steps)
  return gateway
}

async function run(request = "Mejore la descripción", history: HistoryTurn[] = [], deps: Partial<TeacherAssistantDeps> = {}): Promise<TeacherOutcome> {
  return runTeacherAssistant({ gateway, config, now: () => clock, ...deps }, await snapshotOf(world), request, history, "doc-seudonimo")
}

const read = (...claves: string[]) => call("leer_campos", { claves })
const answer = (mensaje: string) => call("responder", { mensaje })
const resultOf = (index: number) => JSON.parse(gateway.toolResults(index).at(-1)!) as PhpRecord
const everythingSent = () => JSON.stringify(gateway.requests)
const idOf = async (key: string) => (await snapshotOf(world)).fields.find((readable) => readable.field.key === key)!.field.id

describe("what the teacher assistant sends first", () => {
  it("uses its own Spanish instructions, four tools and the pseudonym of the teacher", async () => {
    script([answer("Hola.")])

    await run()

    const [request] = gateway.requests
    expect(request.system).toBe(teacherSystemPrompt())
    expect(request.system).toContain("asistente del docente")
    expect(request.tools.map((tool) => tool.name)).toEqual(["leer_campos", "leer_malla", "buscar_en_documentos", "responder"])
    expect(request.tools.at(-1)!.parameters).toMatchObject({ properties: { mensaje: { type: "string" } }, required: ["mensaje"], additionalProperties: false })
    expect(Object.keys(request.tools.at(-1)!.parameters.properties as PhpRecord)).toEqual(["mensaje"])
    expect(request.userTag).toBe("doc-seudonimo")
  })

  it("uses the instructions Administration saved, leaving out an emptied part", async () => {
    script([answer("Hola.")])

    await runTeacherAssistant({ gateway, config, now: () => clock }, { ...(await snapshotOf(world)), instructions: { ...DEFAULT_INSTRUCTIONS, rol: "Eres un tutor de la UEB.", limites: "" } }, "Hola", [], "doc-seudonimo")

    const { system } = gateway.requests[0]!
    expect(system.startsWith("<rol_y_objetivo>\nEres un tutor de la UEB.\n</rol_y_objetivo>\n\n<contexto>\n")).toBe(true)
    expect(system.endsWith(`<ejemplos>\n${DEFAULT_INSTRUCTIONS.ejemplos}\n</ejemplos>`)).toBe(true)
    expect(system).not.toContain("limites_y_seguridad")
    expect(system.match(new RegExp(`^</?(${INSTRUCTION_PARTS.map(({ etiqueta }) => etiqueta).join("|")})>$`, "gm"))).toEqual([
      "<rol_y_objetivo>",
      "</rol_y_objetivo>",
      "<contexto>",
      "</contexto>",
      "<como_trabajar>",
      "</como_trabajar>",
      "<que_recomendar>",
      "</que_recomendar>",
      "<formato_de_la_respuesta>",
      "</formato_de_la_respuesta>",
      "<ejemplos>",
      "</ejemplos>",
    ])
  })

  it("opens with the subject data, the list of readable fields and the request, without any field content", async () => {
    script([answer("Hola.")])

    await run("Mejore la descripción")

    const opening = gateway.requests[0].messages.at(-1)!.content!
    expect(gateway.requests[0].messages).toHaveLength(1)
    expect(opening).toContain('{"asignatura":"Redes de computadoras","codigo":"SW-701","ciclo":"7","carrera":"Software","malla":"Malla SW-8","prerrequisitos":["SW-601 Sistemas operativos"],"horas_docencia":"48","horas_practicas":"32","horas_autonomas":"64","horas_totales":"144","creditos":"3"}')
    expect(opening).toMatch(/^- descripcion \| .+ \| Descripción$/m)
    expect(opening).toMatch(/^- unidades \| .+ \| Unidades$/m)
    expect(opening).not.toContain("propuestas")
    expect(opening).not.toContain("conducta_etica")
    expect(opening).not.toContain("Comprender el funcionamiento")
    expect(opening.endsWith("Pedido del docente:\nMejore la descripción")).toBe(true)
  })

  it("never sends a request or an earlier turn that carries a protected table", async () => {
    script([answer("Hola.")])
    const poisoned = { question: '<div data-block="identificacion">SECRETO-1</div>', answer: '<div data-block="x">SECRETO-2</div>', sentFields: [] }

    await run('<div data-block="identificacion">SECRETO-3</div>', [poisoned])

    expect(everythingSent()).not.toContain("SECRETO")
  })
})

describe("reading the curriculum", () => {
  const curriculumCall = (ciclo: unknown) => call("leer_malla", { ciclo })

  it("returns every subject of the curriculum with its prerequisites and what it is a prerequisite of", async () => {
    script([curriculumCall(0), answer("Leída.")])

    await run("¿Cuál es el requisito de la asignatura Inteligencia Artificial?")

    const result = resultOf(1)
    expect(result.malla).toBe("Malla SW-8")
    expect(result.ciclos).toBe(8)
    expect((result.asignaturas as PhpRecord[]).map((subject) => subject.codigo)).toEqual(["SW-601", "SW-602", "SW-701", "SW-801"])
    expect((result.asignaturas as PhpRecord[])[2]).toEqual({
      codigo: "SW-701",
      nombre: "Redes de computadoras",
      ciclo: 7,
      unidad: "Unidad profesional",
      creditos: "3",
      horas: { docencia: "48", practicas: "32", autonomas: "64" },
      prerrequisitos: ["SW-601"],
      es_prerrequisito_de: ["SW-801"],
    })
  })

  it("can show a single cycle", async () => {
    script([curriculumCall(6), answer("Leída.")])

    await run()

    expect((resultOf(1).asignaturas as PhpRecord[]).map((subject) => subject.nombre)).toEqual(["Sistemas operativos", "Inteligencia artificial"])
  })

  it("refuses a cycle outside the curriculum and says when there is no curriculum", async () => {
    script([curriculumCall(9), answer("Sin malla.")])
    await run()
    expect(resultOf(1)).toEqual({ error: "«ciclo» debe ser un número entero de 0 a 8." })

    world.curriculum = null
    script([curriculumCall(0), answer("Sin malla.")])
    await run()
    expect(resultOf(1)).toEqual({ error: "La malla de esta asignatura no está disponible." })
  })
})

describe("searching the support documents", () => {
  const search = (consulta: unknown) => call("buscar_en_documentos", { consulta })
  const outlineOf = (documento: unknown) => call("ver_indice_documento", { documento })
  const pagesOf = (documento: unknown, desde: unknown, hasta: unknown) => call("leer_paginas_documento", { documento, desde, hasta })
  const asked: string[] = []
  const opened: unknown[][] = []
  const documents = (hits: DocumentHit[] = [], extra: Partial<SupportDocuments> = {}): SupportDocuments => ({
    list: [
      { title: "Reglamento de evaluación", pages: 34 },
      { title: "Perfil de egreso", pages: 3 },
    ],
    search: async (query: string) => {
      asked.push(query)
      return hits
    },
    outline: async (number) => {
      opened.push(["indice", number])
      return []
    },
    pages: async (number, from, to) => {
      opened.push(["paginas", number, from, to])
      return []
    },
    ...extra,
  })
  const NO_OUTLINE = "Este documento no tiene índice; lea sus páginas con leer_paginas_documento o busque con buscar_en_documentos."
  const BAD_RANGE = "Pida de 1 a 10 páginas, entre la 1 y la 34."

  beforeEach(() => {
    asked.length = 0
    opened.length = 0
  })

  it("lists the documents in the opening by number, says to use that number with the new tools, and lists nothing when the career has none", async () => {
    world.documents = documents([])
    script([answer("Hola.")])
    await run("¿Cuánto pesa el examen final?")
    const opening = gateway.requests[0].messages.at(-1)!.content!
    expect(opening).toContain(
      "Documentos de apoyo de la carrera que puede consultar con buscar_en_documentos, o por su número con ver_indice_documento y leer_paginas_documento:\n1. Reglamento de evaluación\n2. Perfil de egreso\n\nPedido del docente:",
    )

    world.documents = null
    script([answer("Hola.")])
    await run()
    expect(gateway.requests[0].messages.at(-1)!.content!).not.toContain("Documentos de apoyo")
  })

  describe("reading them whole", () => {
    const wholeOf = (documentos: unknown, pregunta: unknown = "¿Cuántas faltas se permiten?") => call("leer_documentos", { documentos, pregunta })
    const reading = (reply: string | Error = "El 70 % (documento 1, página 2).") => {
      const received: { question: string; documents: WholeDocument[] }[] = []
      const seconds: (number | undefined)[] = []
      const reader: DocumentReader = {
        read: async (question, documents, given) => {
          seconds.push(given)
          received.push({ question, documents })
          if (reply instanceof Error) throw reply
          return reply
        },
      }
      return { reader, received, seconds }
    }
    const withPages = (text = "Texto") => documents([], { pages: async (number, from, to) => [{ page: from, text: `${text} ${number}` }, { page: to, text: "Fin" }] })

    it("offers leer_documentos and names it in the opening only with documents and a reader", async () => {
      world.documents = withPages()
      script([answer("Hola.")])
      await run("Hola", [], { reader: reading().reader })
      expect(gateway.requests[0].tools.map((tool) => tool.name)).toContain("leer_documentos")
      expect(gateway.requests[0].messages.at(-1)!.content!).toContain("Documentos de apoyo de la carrera que puede leer completos por su número con leer_documentos, o consultar con")

      script([wholeOf([1]), answer("Hola.")])
      await run()
      expect(gateway.requests[0].tools.map((tool) => tool.name)).not.toContain("leer_documentos")
      expect(resultOf(1)).toEqual({ error: "Esa función no existe." })

      world.documents = null
      script([answer("Hola.")])
      await run("Hola", [], { reader: reading().reader })
      expect(gateway.requests[0].tools.map((tool) => tool.name)).not.toContain("leer_documentos")
    })

    it("sends every page of the chosen documents once and gives back the answer with their titles", async () => {
      world.documents = withPages()
      const { reader, received } = reading()
      script([wholeOf([2, 1, 2]), answer("Listo.")])
      await run("Hola", [], { reader })
      expect(received).toEqual([
        {
          question: "¿Cuántas faltas se permiten?",
          documents: [
            { number: 2, title: "Perfil de egreso", pages: [{ page: 1, text: "Texto 2" }, { page: 3, text: "Fin" }] },
            { number: 1, title: "Reglamento de evaluación", pages: [{ page: 1, text: "Texto 1" }, { page: 34, text: "Fin" }] },
          ],
        },
      ])
      expect(resultOf(1)).toEqual({ documentos: [{ numero: 2, titulo: "Perfil de egreso" }, { numero: 1, titulo: "Reglamento de evaluación" }], respuesta: "El 70 % (documento 1, página 2)." })
    })

    it("refuses documents outside the list, an empty question and more text than the limit, without calling the reader", async () => {
      const { reader, received } = reading()
      for (const [asked, error] of [
        [wholeOf([]), "«documentos» debe ser"],
        [wholeOf([1, 3]), "«documentos» debe ser"],
        [wholeOf("1"), "«documentos» debe ser"],
        [wholeOf([1], " "), "Escriba en «pregunta»"],
      ] as const) {
        world.documents = withPages()
        script([asked, answer("Listo.")])
        await run("Hola", [], { reader })
        expect(resultOf(1).error).toContain(error)
      }
      world.documents = withPages("x".repeat(READER_CHARACTERS))
      script([wholeOf([1]), answer("Listo.")])
      await run("Hola", [], { reader })
      expect(resultOf(1).error).toContain("demasiado largos")
      expect(received).toEqual([])
    })

    it("gives the reader only the time that leaves room for an answer, and does not call it when there is none", async () => {
      world.documents = withPages()
      const plenty = reading()
      script([wholeOf([1]), answer("Listo.")])
      await run("Hola", [], { reader: plenty.reader })
      expect(plenty.seconds).toEqual([60])

      const short = reading()
      script([wholeOf([1]), answer("Listo.")])
      await run("Hola", [], { reader: short.reader, config: { ...config, maxSeconds: 75 } })
      expect(short.seconds).toEqual([45])

      const none = reading()
      script([wholeOf([1]), answer("Con lo que tengo.")])
      const outcome = await run("Hola", [], { reader: none.reader, config: { ...config, maxSeconds: 35 } })
      expect(none.received).toEqual([])
      expect(resultOf(1).error).toContain("No queda tiempo")
      expect(outcome.message).toBe("Con lo que tengo.")
    })

    it("keeps going with the other tools when the reader does not answer", async () => {
      world.documents = withPages()
      script([wholeOf([1]), answer("Con la búsqueda.")])
      const outcome = await run("Hola", [], { reader: reading(new DocumentReaderUnavailable("el lector de documentos no respondió.")).reader })
      expect(resultOf(1).error).toBe("No se pudieron leer los documentos completos: el lector de documentos no respondió. Use buscar_en_documentos o leer_paginas_documento.")
      expect(outcome).toMatchObject({ status: "completado", message: "Con la búsqueda." })
    })
  })

  it("offers ver_indice_documento and leer_paginas_documento only when the career has documents", async () => {
    world.documents = documents([])
    script([answer("Hola.")])
    await run()
    expect(gateway.requests[0].tools.map((tool) => tool.name)).toEqual(["leer_campos", "leer_malla", "buscar_en_documentos", "ver_indice_documento", "leer_paginas_documento", "responder"])

    world.documents = null
    script([calls(["ver_indice_documento", { documento: 1 }], ["leer_paginas_documento", { documento: 1, desde: 1, hasta: 2 }]), answer("Sin documentos.")])
    await run()
    expect(gateway.requests[0].tools.map((tool) => tool.name)).not.toContain("ver_indice_documento")
    expect(gateway.requests[0].tools.map((tool) => tool.name)).not.toContain("leer_paginas_documento")
    expect(gateway.toolResults(1).map((result) => JSON.parse(result))).toEqual([{ error: "Esa función no existe." }, { error: "Esa función no existe." }])
  })

  it("returns the passages found with the number and title of their document and their page", async () => {
    world.documents = documents([{ number: 1, title: "Reglamento de evaluación", section: "Capítulo III › Art. 11", page: 4, text: "El examen final pesa el 30 % de la nota." }])
    script([search("  examen final  "), answer("El examen pesa 30 %.")])

    await run("¿Cuánto pesa el examen final?")

    expect(asked).toEqual(["examen final"])
    expect(resultOf(1)).toEqual({ fragmentos: [{ numero: 1, documento: "Reglamento de evaluación", seccion: "Capítulo III › Art. 11", pagina: 4, texto: "El examen final pesa el 30 % de la nota." }] })
  })

  it("tells the model a search brings up to eight passages", async () => {
    script([answer("Hola.")])
    await run()
    const description = gateway.requests[0].tools.find((tool) => tool.name === "buscar_en_documentos")!.description
    expect(description).toContain("hasta 8")
  })

  it("cuts the passages of one search at 20 000 characters in all, marking the cut and leaving out the rest", async () => {
    const passage = (number: number, letter: string) => ({ number, title: "Reglamento de evaluación", section: "", page: number, text: letter.repeat(8000) })
    world.documents = documents([passage(1, "a"), passage(2, "b"), passage(3, "c"), passage(4, "d")])
    script([search("evaluación"), answer("Listo.")])

    await run()

    const found = resultOf(1).fragmentos as PhpRecord[]
    expect(found.map((hit) => hit.pagina)).toEqual([1, 2, 3])
    expect(found.map((hit) => hit.texto)).toEqual(["a".repeat(8000), "b".repeat(8000), "c".repeat(4000) + "\n[texto recortado]"])
  })

  it("suggests other words when nothing is found", async () => {
    world.documents = documents([])
    script([search("rúbrica"), answer("No encontré.")])

    await run()

    expect(resultOf(1)).toEqual({ fragmentos: [], aviso: "No se encontró nada con esas palabras. Pruebe con otras o con sinónimos." })
  })

  it("refuses an empty query and says when the career has no documents with text", async () => {
    world.documents = documents([])
    script([search("   "), answer("Sin consulta.")])
    await run()
    expect(resultOf(1)).toEqual({ error: "Escriba en «consulta» de 1 a 200 caracteres." })
    expect(asked).toEqual([])

    world.documents = null
    script([search("examen"), answer("Sin documentos.")])
    await run()
    expect(resultOf(1)).toEqual({ error: "La carrera no tiene documentos de apoyo con texto." })
  })

  it("shows the outline of a document by its number with its title, page count and sections, and says when it has none", async () => {
    const sections = [
      { title: "Capítulo 1. Evaluación", from: 1, to: 4, summary: "Cómo se califica cada parcial." },
      { title: "Capítulo 2. Recuperación", from: 5, to: 9, summary: "Quién rinde el examen de recuperación." },
    ]
    world.documents = documents([], {
      outline: async (number) => {
        opened.push(["indice", number])
        return number === 1 ? sections : []
      },
    })
    script([outlineOf(1), outlineOf(2), answer("Listo.")])

    await run("¿Qué dice el reglamento de la recuperación?")

    expect(opened).toEqual([
      ["indice", 1],
      ["indice", 2],
    ])
    expect(resultOf(1)).toEqual({
      documento: "Reglamento de evaluación",
      paginas: 34,
      secciones: [
        { titulo: "Capítulo 1. Evaluación", desde: 1, hasta: 4, resumen: "Cómo se califica cada parcial." },
        { titulo: "Capítulo 2. Recuperación", desde: 5, hasta: 9, resumen: "Quién rinde el examen de recuperación." },
      ],
    })
    expect(resultOf(2)).toEqual({ documento: "Perfil de egreso", paginas: 3, secciones: [], aviso: NO_OUTLINE })
  })

  it("refuses a document number that is not in the list", async () => {
    world.documents = documents([])
    script([calls(["ver_indice_documento", { documento: 0 }], ["ver_indice_documento", { documento: 3 }], ["ver_indice_documento", { documento: "1" }], ["leer_paginas_documento", { documento: 1.5, desde: 1, hasta: 2 }]), answer("Listo.")])

    await run()

    expect(gateway.toolResults(1).map((result) => JSON.parse(result))).toEqual(Array.from({ length: 4 }, () => ({ error: "No hay un documento con ese número." })))
    expect(opened).toEqual([])
  })

  it("reads the pages asked for, each with its text, and an empty text for a page without any", async () => {
    world.documents = documents([], {
      pages: async (number, from, to) => {
        opened.push(["paginas", number, from, to])
        return [
          { page: 12, text: "Artículo 30. El examen final pesa el 30 %.\n\nArtículo 31. La recuperación reemplaza la nota más baja." },
          { page: 14, text: "Artículo 35. Asistencia mínima del 70 %." },
        ]
      },
    })
    script([pagesOf(1, 12, 14), answer("Listo.")])

    await run("¿Qué dice el reglamento de la recuperación?")

    expect(opened).toEqual([["paginas", 1, 12, 14]])
    expect(resultOf(1)).toEqual({
      documento: "Reglamento de evaluación",
      paginas: [
        { pagina: 12, texto: "Artículo 30. El examen final pesa el 30 %.\n\nArtículo 31. La recuperación reemplaza la nota más baja." },
        { pagina: 13, texto: "" },
        { pagina: 14, texto: "Artículo 35. Asistencia mínima del 70 %." },
      ],
    })
  })

  it("reads at most ten pages at a time, inside the document, naming the valid range otherwise", async () => {
    world.documents = documents([])
    script([calls(["leer_paginas_documento", { documento: 1, desde: 0, hasta: 2 }], ["leer_paginas_documento", { documento: 1, desde: 5, hasta: 4 }], ["leer_paginas_documento", { documento: 1, desde: 30, hasta: 35 }], ["leer_paginas_documento", { documento: 1, desde: 1, hasta: 11 }], ["leer_paginas_documento", { documento: 1, desde: "1", hasta: 2 }]), pagesOf(1, 25, 34), answer("Listo.")])

    await run()

    expect(gateway.toolResults(1).map((result) => JSON.parse(result))).toEqual(Array.from({ length: 5 }, () => ({ error: BAD_RANGE })))
    expect(opened).toEqual([["paginas", 1, 25, 34]])
    expect((resultOf(2).paginas as PhpRecord[]).map((page) => page.pagina)).toEqual([25, 26, 27, 28, 29, 30, 31, 32, 33, 34])
  })

  it("cuts the pages read at 20 000 characters in all, marking the cut and leaving out the rest", async () => {
    world.documents = documents([], { pages: async () => ["a", "b", "c", "d"].map((letter, index) => ({ page: index + 1, text: letter.repeat(8000) })) })
    script([pagesOf(1, 1, 4), answer("Listo.")])

    await run()

    expect(resultOf(1).paginas).toEqual([
      { pagina: 1, texto: "a".repeat(8000) },
      { pagina: 2, texto: "b".repeat(8000) },
      { pagina: 3, texto: "c".repeat(4000) + "\n[texto recortado]" },
    ])
  })

  it("never sends document text that carries disability data", async () => {
    const secret = '<div data-block="identificacion">SECRETO</div>'
    world.documents = {
      list: [{ title: secret, pages: 3 }],
      search: async () => [{ number: 1, title: secret, section: "", page: 1, text: secret }],
      outline: async () => [{ title: secret, from: 1, to: 1, summary: secret }],
      pages: async () => [{ page: 1, text: secret }],
    }
    script([search("examen"), outlineOf(1), pagesOf(1, 1, 1), answer("Listo.")])

    await run()

    expect(everythingSent()).not.toContain("SECRETO")
    expect(resultOf(1)).toEqual({ fragmentos: [{ numero: 1, documento: OMITTED, pagina: 1, texto: OMITTED }] })
    expect(resultOf(2)).toEqual({ documento: OMITTED, paginas: 3, secciones: [{ titulo: OMITTED, desde: 1, hasta: 1, resumen: OMITTED }] })
    expect(resultOf(3)).toEqual({ documento: OMITTED, paginas: [{ pagina: 1, texto: OMITTED }] })
  })
})

describe("reading fields", () => {
  it("returns the content of the readable fields it asks for, and only of those", async () => {
    script([read("objetivo_general", "conducta_etica", "firmas"), answer("Leído.")])

    const outcome = await run()

    const result = resultOf(1)
    expect(result.claves_no_disponibles).toBe(2)
    expect(result.campos).toEqual([
      {
        clave: "objetivo_general",
        seccion: expect.any(String),
        nombre: "Objetivo general",
        contenido: "Comprender el funcionamiento de las redes.",
      },
    ])
    expect(gateway.toolResults(1).join("")).not.toContain("conducta_etica")
    expect(outcome.sentFields).toEqual([await idOf("objetivo_general")])
  })

  it("answers with a fixed error that repeats nothing when no key is available", async () => {
    script([read("clave-INVENTADA"), answer("No pude leer.")])

    const outcome = await run()

    expect(resultOf(1)).toEqual({ error: "Ninguna de esas claves está disponible. Use las claves de la lista del pedido." })
    expect(outcome.sentFields).toEqual([])
  })

  it("shows each space of a field with fixed text as the teacher sees it, without destinations", async () => {
    fieldByKey(world.template, "descripcion").content = docOf(line("Fijo."), para(words("Enfoque: "), answerSpace({ maxLength: 40, help: "Escriba el enfoque" })))
    script([read("descripcion"), answer("Leído.")])

    await run()

    const [field] = resultOf(1).campos as PhpRecord[]
    expect(field.contenido).toBe("Fijo.\nEnfoque: [espacio para escribir: Escriba el enfoque]")
    expect(field).not.toHaveProperty("destinos")
  })
})

describe("what the teacher assistant knows about each field", () => {
  const objectives = (objetivos: string[]) => {
    const content = structuredClone(fieldByKey(world.template, "objetivos_especificos").content) as { content: { attrs: PhpRecord }[] }
    content.content[0].attrs.value = { objetivos }
    teacherWrites(world, "objetivos_especificos", content)
  }

  it("lists in the opening the help of a field, the empty required fields, the sections still closed and the first incomplete one", async () => {
    for (const key of ["correquisitos_asignatura", "nombre_campus"]) world.allowed.add(key)
    script([answer("Hola.")])

    await run()

    const opening = gateway.requests[0].messages.at(-1)!.content!
    expect(opening).toMatch(/^- correquisitos_asignatura \| .+ \| Correquisitos\n {2}ayuda: Si la asignatura no tiene correquisitos, escriba «Ninguno»\.$/m)
    expect(opening).toMatch(/^- nombre_campus \| .+ \| Campus universitario\n {2}falta llenarlo$/m)
    expect(opening).toMatch(/^- descripcion \| .+ \| Descripción\n {2}falta llenarlo · su sección aún está cerrada$/m)
    expect(opening).toMatch(/^- objetivo_general \| .+ \| Objetivo general\n {2}su sección aún está cerrada$/m)
    expect(opening).not.toContain(";")
    expect(opening).toContain("El formulario se llena en orden: están abiertas todas las secciones hasta «1. Identificación institucional», la primera incompleta. Solo las que vienen después están cerradas hasta completarla.")
    expect(opening).not.toContain("una sección a la vez")
  })

  it("says so when no required field is empty", async () => {
    world.template.sections = world.template.sections.filter((section) => section.title === "2. Descripción de la asignatura")
    teacherWrites(world, "descripcion", docOf(line("Estudia las redes.")))
    script([answer("Hola.")])

    await run()

    expect(gateway.requests[0].messages.at(-1)!.content).toContain("Todos los campos obligatorios tienen texto.")
  })

  it("reads the help of the field, the rules of its lists and the example shown in each empty entry", async () => {
    for (const key of ["correquisitos_asignatura", "objetivos_especificos"]) world.allowed.add(key)
    objectives(["Analizar datos", ""])
    script([read("correquisitos_asignatura", "objetivos_especificos"), answer("Leído.")])

    await run()

    const [prerequisites, listed] = resultOf(1).campos as PhpRecord[]
    expect(prerequisites).toMatchObject({ ayuda: "Si la asignatura no tiene correquisitos, escriba «Ninguno»." })
    expect(listed).toEqual({
      clave: "objetivos_especificos",
      seccion: expect.any(String),
      nombre: "Objetivos específicos",
      contenido: "Objetivo 1: Analizar datos\nObjetivo 2: [vacío] (ejemplo que se ve en el recuadro vacío: Escribe un objetivo específico.)",
      reglas: ["Objetivos: de 1 a 8 entradas de hasta 1000 caracteres.", "Ayuda de cada objetivo: Escribe un objetivo específico."],
    })
  })

  it("reads the options Coordination prepared for the field and says they come from Coordination", async () => {
    world.allowed.add("habilidades_blandas")
    world.optionBank = [{ id: "o1", options: ["Trabajo en equipo", "Comunicación"], targets: ["habilidades_blandas"] }]
    script([read("habilidades_blandas", "descripcion"), answer("Leído.")])

    await run()

    const opening = gateway.requests[0].messages.at(-1)!.content!
    expect(opening).toMatch(/^- habilidades_blandas \| .+\n {2}.*tiene opciones de Coordinación/m)
    const [skills, description] = resultOf(1).campos as PhpRecord[]
    expect(skills.opciones_coordinacion).toEqual([{ para: "Habilidades blandas", opciones: ["Trabajo en equipo", "Comunicación"] }])
    expect(description).not.toHaveProperty("opciones_coordinacion")
  })

  it("gives the model nothing from the old «Insertar opción» options a stored setup still carries", async () => {
    const snapshot = await snapshotOf(world)
    const field = fieldByKey(world.template, "descripcion")
    const templates = { ...snapshot.templates, [field.id]: markTeacherChoice(docOf(line("Enfoque:")), { kind: "varias", options: ["Aula invertida", "Estudio de casos"] }) }
    const withOptions = assistantSnapshot({ ...snapshot, templates })
    script([read("descripcion"), answer("Leído.")])

    await runTeacherAssistant({ gateway, config, now: () => clock }, withOptions, "Sugiera un enfoque", [], "doc-seudonimo")

    expect(JSON.stringify(gateway.requests.map((request) => request.messages))).not.toMatch(/Insertar opción|opciones_para_insertar|Aula invertida/)
    const [description] = resultOf(1).campos as PhpRecord[]
    expect(description).not.toHaveProperty("opciones_para_insertar")
  })

  it("tells the model how fields relate, to follow the help, to use the options the teacher sees and to suggest choices by name", async () => {
    script([answer("Hola.")])

    await run()

    const system = gateway.requests[0]!.system
    for (const rule of [
      "redacta cada resultado a partir del objetivo del mismo número",
      "Nada se copia solo de un campo a otro",
      "«Escriba de 1 a 8 respuestas»",
      "cada casilla como «columna: contenido»",
      "dile en una frase que no puedes verlo",
      "Si un campo o un espacio trae «ayuda», síguela",
      "vienen de Coordinación",
      "cuál es la primera sección incompleta",
      "el docente lo pegará cuando la abra",
      "recomienda la opción con su nombre exacto",
    ]) expect(system, rule).toContain(rule)
    for (const gone of ["se copia solo a la unidad", "de hasta 1000 caracteres", "correquisitos, campus", "propuesta", "destino", "fundamento", "Insertar opción", "opciones_para_insertar"]) expect(system, gone).not.toContain(gone)
  })
})

describe("a field too long to be shown whole", () => {
  it("is sent cut", async () => {
    teacherWrites(world, "objetivo_general", docOf(line("a".repeat(15000)), line("b".repeat(15000))))
    script([read("objetivo_general"), answer("Leído.")])

    await run()

    const [field] = JSON.parse(gateway.toolResults(1)[0]).campos as PhpRecord[]
    expect(String(field.contenido)).toHaveLength(20000 + "\n[texto recortado]".length)
  })
})

describe("the answer", () => {
  it("is the message, and every field that was sent is counted", async () => {
    script([read("descripcion", "objetivo_general"), answer("Le sugiero esta descripción.")])

    const outcome = await run()

    expect(outcome).toMatchObject({ status: "completado", message: "Le sugiero esta descripción.", errorCode: null, steps: 2, gatewayVersion: "guion" })
    expect(outcome).not.toHaveProperty("proposals")
    expect(outcome.sentFields.toSorted()).toEqual([await idOf("descripcion"), await idOf("objetivo_general")].toSorted())
    expect(outcome.usage).toEqual({ prompt: 200, completion: 20, cached: 160 })
    expect(outcome.trace).toEqual([
      { paso: 1, funcion: "leer_campos", resultado: "ok" },
      { paso: 2, funcion: "responder", resultado: "ok" },
    ])
  })

  it("keeps the whole message up to 12000 characters, with its lines and blank lines", async () => {
    const grouped = "Le sugiero:\n\n**Objetivos específicos**\n\n- Analizar redes\n- Diseñar redes"
    script([answer(`${grouped}\n\n${"a".repeat(13000)}`)])

    const outcome = await run()

    expect([...outcome.message]).toHaveLength(12000)
    expect(outcome.message.startsWith(grouped)).toBe(true)
  })

  it("refuses an empty message and lets the model write it again", async () => {
    script([answer("  \n "), answer("Ahora sí.")])

    const outcome = await run()

    expect(resultOf(1)).toEqual({ error: "El parámetro «mensaje» no puede quedar vacío." })
    expect(outcome).toMatchObject({ status: "completado", message: "Ahora sí." })
  })

  it("is asked as markdown with a bold title per field, real lists and blank lines, never «;», and suggested texts ready to paste", async () => {
    script([answer("Hola.")])

    await run()

    const system = gateway.requests[0]!.system
    const description = String((gateway.requests[0]!.tools.at(-1)!.parameters.properties as Record<string, PhpRecord>).mensaje.description)
    for (const rule of [
      "contenido final, tal como quedará en el sílabo",
      "No pongas dentro instrucciones, consejos ni notas para el docente",
      "no lo inventes",
      "el nombre del campo en negrita en su propia línea (por ejemplo **Objetivos específicos**)",
      "empezando con «- » o con «1. »",
      "Nunca los unas con «;»",
      "Deja una línea en blanco entre grupos y entre párrafos",
      "como máximo, con una frase corta",
      "trata al docente de usted",
      "No ves el catálogo de la biblioteca. No inventes libros, autores, enlaces, normas ni datos de la universidad",
      "No uses cursivas",
      "cada subtema en su propia línea, con dos espacios antes de «- »",
      "No expliques los números entre corchetes",
      "aunque la ayuda del campo los muestre en una sola línea",
    ]) expect(system, rule).toContain(rule)
    expect(system).not.toContain("tres frases")
    for (const rule of ["**Objetivos específicos**", "«- »", "«;»", "línea en blanco", "No uses cursivas", "cada subtema en su propia línea, con dos espacios antes de «- »", "No expliques los números entre corchetes", "aunque la ayuda del campo los muestre en una sola línea"]) expect(description, rule).toContain(rule)
    expect(description).not.toContain("tres frases")
    for (const old of ["listas dentro de otra lista", "«- **Tema:** subtemas»"]) {
      expect(system).not.toContain(old)
      expect(description).not.toContain(old)
    }
  })

  it("tells the model never to write the hidden-data markers in a suggested text", async () => {
    script([answer("Hola.")])

    await run()

    expect(gateway.requests[0]!.system).toContain("nunca los escribas en un texto sugerido")
  })

  it("stops after too many consecutive errors", async () => {
    script(Array.from({ length: 5 }, () => read("clave-INVENTADA")))

    const outcome = await run()

    expect(outcome).toMatchObject({ status: "fallido", errorCode: TOO_MANY_ERRORS, message: "No pude completar el pedido. Intente explicarlo de otra forma." })
    expect(gateway.requests).toHaveLength(4)
  })

  it("takes a plain text reply as the message", async () => {
    script([{ gatewayVersion: "guion", content: "¿Qué enfoque quiere?", toolCalls: [], usage: { prompt: 1, completion: 1, cached: 0 } }])

    expect(await run()).toMatchObject({ status: "completado", message: "¿Qué enfoque quiere?" })
  })

  it("reports an unknown function and goes on", async () => {
    script([calls(["guardar_campo", { clave: "descripcion" }]), answer("Listo.")])

    const outcome = await run()

    expect(resultOf(1)).toEqual({ error: "Esa función no existe." })
    expect(outcome.status).toBe("completado")
  })
})

describe("failures of the loop", () => {
  it("answers a provider failure in Spanish without passing its detail on", async () => {
    script([new AiProviderError(NO_BALANCE, "saldo 0 de la cuenta 123")])

    expect(await run()).toMatchObject({ status: "fallido", errorCode: NO_BALANCE, message: "El asistente no está disponible por ahora. Puede seguir editando su sílabo." })
  })

  it("retries after an invalid reply of the provider without telling it why", async () => {
    script([new AiContractException("detalle interno"), answer("Listo.")])

    expect((await run()).status).toBe("completado")
    expect(JSON.stringify(gateway.requests[1])).not.toContain("detalle interno")
  })

  it("offers only responder in the last step, so a long search still ends with an answer", async () => {
    config = { ...config, maxSteps: 2 }
    script([read("descripcion"), answer("Con lo que tengo: **Descripción**")])

    const outcome = await run()

    expect(gateway.requests[0].tools.map((tool) => tool.name)).toContain("leer_campos")
    expect(gateway.requests[1].tools.map((tool) => tool.name)).toEqual(["responder"])
    expect(outcome).toMatchObject({ status: "completado", message: "Con lo que tengo: **Descripción**" })
  })

  it("tells the model, after the first step, which step it is on and how much time is left, without changing what it already sent", async () => {
    config = { ...config, maxSteps: 3, maxSeconds: 100 }
    const inner = scriptedGateway([read("descripcion"), read("descripcion"), answer("Listo.")])
    gateway = inner
    const stepping: AiAgentGateway = { version: () => "x", step: async (request) => ((clock += 30_000), inner.step(request)) }

    await run("Pedido", [], { gateway: stepping })

    const tail = (index: number) => inner.requests[index].messages.at(-1)!
    expect(tail(0).content).toContain("Pedido del docente:")
    expect(tail(1)).toMatchObject({ role: "user", content: "Paso 2 de 3. Quedan unos 70 s." })
    expect(tail(2)).toMatchObject({ role: "user", content: "Paso 3 de 3, el último: responde ahora con lo que tengas. Quedan unos 40 s." })
    expect(inner.requests[2].messages.slice(0, inner.requests[1].messages.length - 1)).toEqual(inner.requests[1].messages.slice(0, -1))
    expect(inner.requests[2].messages.some((message) => message.content?.startsWith("Paso 2 de"))).toBe(false)
  })

  it("has a step limit and a time limit", async () => {
    config = { ...config, maxSteps: 2 }
    script([read("descripcion"), read("descripcion")])
    expect(await run()).toMatchObject({ status: "fallido", errorCode: STEP_LIMIT })

    const slow: AiAgentGateway = { version: () => "lento", step: async () => ((clock += 121_000), read("descripcion")) }
    gateway = slow as ScriptedGateway
    config = testConfig()
    expect(await run()).toMatchObject({ status: "fallido", errorCode: TIME_LIMIT })
  })

  it("stops calling the provider as soon as the request is no longer allowed", async () => {
    let checks = 0
    script([read("descripcion"), answer("No debe llegar.")])

    const outcome = await run("Pedido", [], { permitted: async () => ++checks === 1 })

    expect(outcome).toMatchObject({ status: "fallido", errorCode: "no_permitido", message: TEACHER_NOT_ALLOWED })
    expect(gateway.requests).toHaveLength(1)
  })
})

describe("the conversation sent again", () => {
  const turn = (sentFields: string[], label: string): HistoryTurn => ({ question: `Pregunta ${label}`, answer: `Respuesta ${label}`, sentFields })

  it("keeps only the turns whose every field is still readable", async () => {
    const kept = turn([await idOf("descripcion")], "vigente")
    const mixed = turn([await idOf("descripcion"), await idOf("objetivo_general")], "mezclada")
    const free = turn([], "sin-campos")
    world.allowed.delete("objetivo_general")

    expect(teacherHistory([kept, mixed, free], await snapshotOf(world))).toEqual([kept, free])
  })

  it("sends earlier turns before the new request and carries their fields over to the new answer", async () => {
    const earlier = turn([await idOf("objetivo_general")], "anterior")
    script([answer("Sigo.")])

    const outcome = await run("Ahora más corto", [earlier])

    expect(gateway.requests[0].messages.slice(0, 2)).toEqual([
      { role: "user", content: "Pregunta anterior" },
      { role: "assistant", content: "Respuesta anterior" },
    ])
    expect(outcome.sentFields).toEqual([await idOf("objetivo_general")])
  })

  it("sends an earlier answer as long as an answer may be, with the texts it suggested", async () => {
    const suggested = `Le sugiero:\n\n**Descripción**\n\n${"a".repeat(11000)}`
    script([answer("Sigo.")])

    await run("Ahora más corto", [{ question: "Pregunta", answer: suggested, sentFields: [] }])

    expect(gateway.requests[0].messages[1]).toEqual({ role: "assistant", content: suggested })
  })

  it("sends an earlier answer with the addresses of its numbered pages after its text, so the numbers keep their meaning", async () => {
    const sources = [
      { n: 1, url: "https://scielo.org/redes" },
      { n: 2, url: "https://www.redalyc.org/enlace" },
    ]
    script([answer("Sigo.")])

    await run("Ahora más corto", [{ question: "Pregunta", answer: "- Modelo OSI [1]\n- Tramas [2]", sentFields: [], sources }, turn([], "sin-fuentes")])

    expect(gateway.requests[0].messages[1]).toEqual({ role: "assistant", content: "- Modelo OSI [1]\n- Tramas [2]\n\nFuentes: [1] https://scielo.org/redes · [2] https://www.redalyc.org/enlace" })
    expect(gateway.requests[0].messages[3]).toEqual({ role: "assistant", content: "Respuesta sin-fuentes" })
  })

  it("drops a turn that is no longer allowed even if the caller passes it", async () => {
    const forbidden = turn([await idOf("objetivo_general")], "prohibida")
    world.allowed.delete("objetivo_general")
    script([answer("Sigo.")])

    const outcome = await run("Otra cosa", [forbidden])

    expect(everythingSent()).not.toContain("prohibida")
    expect(outcome.sentFields).toEqual([])
  })
})

describe("the pseudonym sent to the provider", () => {
  it("is a keyed hash with the prefix of the teacher", () => {
    const hash = createHmac("sha256", "clave").update("usuario-1").digest("hex").slice(0, 32)

    expect(userTag("usuario-1", "clave", "doc")).toBe(`doc-${hash}`)
  })
})

describe("the simulated driver of the teacher assistant", () => {
  const simulate = async () => runTeacherAssistant({ gateway: teacherBaselineGateway, config, now: () => clock }, await snapshotOf(world), "Mejore la descripción", [], "doc-x")

  it("reads the first readable field and answers a fixed message, always the same", async () => {
    const outcome = await simulate()

    expect(outcome).toMatchObject({ status: "completado", message: SIMULATED_ANSWER, steps: 2, gatewayVersion: "teacher-simulator-v1" })
    expect(outcome.trace.map((step) => [step.funcion, step.resultado])).toEqual([["leer_campos", "ok"], ["responder", "ok"]])
    expect(outcome.sentFields).toEqual([await idOf("descripcion")])
    expect(await simulate()).toEqual(outcome)
  })

  it("answers without reading when nothing is readable", async () => {
    world = teacherWorld()

    expect(await simulate()).toMatchObject({ status: "completado", message: SIMULATED_ANSWER, steps: 1, sentFields: [] })
  })

  it("is chosen by the baseline driver", () => {
    expect(teacherGatewayFor(aiConfig({ AI_DRIVER: "baseline" }))).toBe(teacherBaselineGateway)
    expect(teacherGatewayFor(aiConfig({ AI_DRIVER: "deepseek", AI_MODEL: "deepseek-flash" })).version()).toBe("deepseek:deepseek-flash")
    expect(teacherGatewayFor(aiConfig({})).version()).toBe("disabled-v1")
  })
})

describe("searching the trusted pages on the internet", () => {
  const hit = { titulo: "Redes de computadoras: temas", url: "https://scielo.org/redes", resumen: "Capa física, enlace de datos y red." }
  const fakeWeb = (overrides: Partial<WebSearch> = {}): WebSearch & { queries: string[]; urls: string[] } => {
    const queries: string[] = []
    const urls: string[] = []
    return {
      sites: ["scielo.org", "redalyc.org"],
      queries,
      urls,
      search: async (query) => {
        queries.push(query)
        return [hit]
      },
      read: async (url) => {
        urls.push(url)
        return { titulo: "Redes", url, contenido: "Unidad 1: modelo OSI." }
      },
      ...overrides,
    }
  }

  it("offers buscar_en_internet and leer_pagina and names the trusted pages only when there is a list", async () => {
    script([answer("Hola.")])
    await run("Deme temas", [], { web: fakeWeb() })

    const [request] = gateway.requests
    expect(request.tools.map((tool) => tool.name)).toEqual(["leer_campos", "leer_malla", "buscar_en_documentos", "buscar_en_internet", "leer_pagina", "responder"])
    expect(request.messages.at(-1)!.content).toContain("Páginas confiables donde puede buscar con buscar_en_internet:\n- scielo.org\n- redalyc.org")

    script([answer("Hola.")])
    await run("Deme temas", [], { web: null })
    expect(gateway.requests[0].tools.map((tool) => tool.name)).not.toContain("buscar_en_internet")
    expect(gateway.requests[0].messages.at(-1)!.content).not.toContain("Páginas confiables")
  })

  it("returns the results and the page read to the model, each with its number", async () => {
    const web = fakeWeb()
    script([call("buscar_en_internet", { consulta: "temas de redes de computadoras" }), call("leer_pagina", { url: hit.url }), answer("**Unidades**\n\n- Modelo OSI [1]")])

    const outcome = await run("Deme temas para las unidades", [], { web })

    expect(web.queries).toEqual(["temas de redes de computadoras"])
    expect(web.urls).toEqual([hit.url])
    expect(resultOf(1)).toEqual({ resultados: [{ n: 1, ...hit }] })
    expect(resultOf(2)).toEqual({ pagina: { n: 1, titulo: "Redes", url: hit.url, contenido: "Unidad 1: modelo OSI." } })
    expect(outcome.message).toBe("**Unidades**\n\n- Modelo OSI [1]")
    expect(outcome.sources).toEqual([{ n: 1, titulo: hit.titulo, url: hit.url, sitio: "scielo.org", resumen: hit.resumen }])
  })

  it("numbers the pages in the order they appear, keeps the number of a page found again and gives every page with the answer", async () => {
    const second = { titulo: "Enlace de datos", url: "https://www.redalyc.org/enlace", resumen: "Tramas y control de errores." }
    const page = `# Capa de red\n\n${"Enrutamiento ".repeat(40)}`
    const web = fakeWeb({
      search: async (query) => (query === "redes" ? [hit, second] : [second, hit]),
      read: async (url) => ({ titulo: url === second.url ? "Otro título" : "Capa de red", url, contenido: page }),
    })
    script([
      call("buscar_en_internet", { consulta: "redes" }),
      call("buscar_en_internet", { consulta: "enlace" }),
      call("leer_pagina", { url: second.url }),
      call("leer_pagina", { url: "https://revistas.scielo.org/red" }),
      answer("- Modelo OSI [1]\n- Tramas [2]\n- Enrutamiento [3]"),
    ])

    const outcome = await run("Deme temas", [], { web })

    expect(resultOf(1)).toEqual({ resultados: [{ n: 1, ...hit }, { n: 2, ...second }] })
    expect(resultOf(2)).toEqual({ resultados: [{ n: 2, ...second }, { n: 1, ...hit }] })
    expect(resultOf(3)).toEqual({ pagina: { n: 2, titulo: "Otro título", url: second.url, contenido: page } })
    expect(resultOf(4)).toEqual({ pagina: { n: 3, titulo: "Capa de red", url: "https://revistas.scielo.org/red", contenido: page } })
    expect(outcome.sources).toEqual([
      { n: 1, titulo: hit.titulo, url: hit.url, sitio: "scielo.org", resumen: hit.resumen },
      { n: 2, titulo: second.titulo, url: second.url, sitio: "redalyc.org", resumen: second.resumen },
      { n: 3, titulo: "Capa de red", url: "https://revistas.scielo.org/red", sitio: "revistas.scielo.org", resumen: `# Capa de red ${"Enrutamiento ".repeat(40)}`.slice(0, 300).trim() },
    ])
  })

  it("gives no sources when nothing was searched or the search failed", async () => {
    script([answer("Hola.")])
    expect((await run("Deme temas", [], { web: fakeWeb() })).sources).toEqual([])

    const failing = fakeWeb({
      search: async () => {
        throw new WebSearchUnavailable("La búsqueda en internet no respondió.")
      },
    })
    script([call("buscar_en_internet", { consulta: "redes" }), answer("Sin resultados.")])
    expect((await run("Deme temas", [], { web: failing })).sources).toEqual([])
  })

  it("turns a failed search, a refused page and a bad argument into tool errors and keeps answering", async () => {
    const web = fakeWeb({
      search: async () => {
        throw new WebSearchUnavailable("La búsqueda en internet no respondió.")
      },
      read: async () => {
        throw new WebPageRefused("Solo se pueden leer direcciones https de las páginas confiables.")
      },
    })
    script([call("buscar_en_internet", { consulta: "redes" }), call("leer_pagina", { url: "https://otra.com" }), call("buscar_en_internet", { consulta: "" }), answer("Sin resultados.")])

    const outcome = await run("Deme temas", [], { web })

    expect(resultOf(1)).toEqual({ error: "La búsqueda en internet no está disponible ahora: La búsqueda en internet no respondió. Responda con lo que ya tiene." })
    expect(resultOf(2)).toEqual({ error: "Solo se pueden leer direcciones https de las páginas confiables." })
    expect(resultOf(3)).toEqual({ error: "Escriba en «consulta» de 1 a 200 caracteres." })
    expect(outcome.message).toBe("Sin resultados.")
  })

  it("does not run the internet tools when there is no list", async () => {
    script([call("buscar_en_internet", { consulta: "redes" }), answer("Listo.")])

    await run("Deme temas", [], { web: null })

    expect(resultOf(1)).toEqual({ error: "Esa función no existe." })
  })

  it("tells the model to search only the trusted pages, name each page and treat their text as data", () => {
    const prompt = teacherSystemPrompt()
    expect(prompt).toContain("buscar_en_internet")
    expect(prompt).toContain("leer_pagina")
    expect(prompt).toContain("Si el pedido no trae páginas confiables, no tienes internet.")
    expect(prompt).not.toContain("No tienes internet ni catálogo de biblioteca.")
  })

  it("asks the model to cite a page by its number in brackets and never to list the sources in the message", async () => {
    script([answer("Hola.")])

    await run("Deme temas", [], { web: fakeWeb() })

    const system = gateway.requests[0]!.system
    const description = String((gateway.requests[0]!.tools.at(-1)!.parameters.properties as Record<string, PhpRecord>).mensaje.description)
    for (const text of [system, description]) {
      expect(text).toContain("«Límites laterales [2]»")
      expect(text).toContain("Nunca escribas una lista de fuentes")
    }
    expect(system).toContain("nómbralo con su página")
    expect(system).not.toContain("escribe su título y su dirección completa")
  })
})
