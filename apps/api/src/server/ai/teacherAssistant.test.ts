// @vitest-environment node
import { DEFAULT_INSTRUCTIONS, INSTRUCTION_PARTS } from "@silabos/shared/lib/assistantInstructions"
import { createHmac } from "node:crypto"
import { beforeEach, describe, expect, it } from "vitest"
import type { PhpRecord } from "../configuration/phpValues"
import { STEP_LIMIT, TEACHER_NOT_ALLOWED, TIME_LIMIT, TOO_MANY_ERRORS, userTag } from "./assistantShared"
import { aiConfig, type AiConfig } from "./config"
import { AiContractException, AiProviderError, NO_BALANCE, type AiAgentGateway, type AiAgentStep } from "./gateway"
import { assistantSnapshot, OMITTED } from "./teacherContext"
import { DocumentReaderUnavailable, READER_BYTES, READER_INSTRUCTIONS, type DocumentReader, type ReadRequest } from "./documentReader"
import { runTeacherAssistant, teacherHistory, type HistoryTurn, type TeacherAssistantDeps, type TeacherOutcome } from "./teacherAssistant"
import { teacherBaselineGateway, teacherGatewayFor, SIMULATED_ANSWER } from "./teacherGateway"
import type { DocumentIndex, SupportDocuments } from "./teacherDocuments"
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
const answer = (mensaje: string) => call("responder_docente", { mensaje })
const resultOf = (index: number) => JSON.parse(gateway.toolResults(index).at(-1)!) as PhpRecord
const everythingSent = () => JSON.stringify(gateway.requests)
const traced = ({ trace }: TeacherOutcome) => trace.map(({ funcion, resultado, detalle }) => [funcion, resultado, detalle ?? null])
const idOf = async (key: string) => (await snapshotOf(world)).fields.find((readable) => readable.field.key === key)!.field.id

describe("what the teacher assistant sends first", () => {
  it("uses its own Spanish instructions, its tools and the pseudonym of the teacher", async () => {
    script([answer("Hola.")])

    await run()

    const [request] = gateway.requests
    expect(request.system).toBe(teacherSystemPrompt())
    expect(request.system).toContain("asistente del docente")
    expect(request.tools.map((tool) => tool.name)).toEqual(["leer_campos", "leer_malla", "responder_docente"])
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

describe("reading the support documents", () => {
  const QUESTION = "¿Cuántas faltas se permiten?"
  const indexesOf = (documentos: unknown) => call("ver_indice_documentos", { documentos })
  const readingOf = (documento: unknown, desde: unknown = 0, hasta: unknown = desde, abrir_pdf: unknown = false, pregunta: unknown = QUESTION) => call("leer_documento", { documento, desde, hasta, pregunta, abrir_pdf })
  const part = (title: string, from: number, to: number, topic = "", summary = "") => ({ title, from, to, topic, summary })
  const rubric = { title: "Rúbrica oral", from: 16, to: 19, columns: ["Criterio", "Nivel 1", "Nivel 5"], rows: [["Claridad", "No se entiende", "Se entiende"]] }
  const regulation: DocumentIndex = {
    facts: [],
    tables: [rubric],
    sections: [part("Evaluación", 8, 12, "Notas y asistencia", "- Nota mínima: **7** (página 11)."), part("Actas", 12, 13, "Quién autoriza corregir un acta"), part("Rúbricas", 16, 19, "Cómo se califica una exposición")],
  }
  const nothing: DocumentIndex = { facts: [], tables: [], sections: [] }
  const documents = (extra: Partial<SupportDocuments> = {}): SupportDocuments => ({
    list: [
      { title: "Reglamento de evaluación", topic: "Cómo se califica.", bytes: 1000, fileId: "v-1" },
      { title: "Perfil de egreso", topic: "", bytes: 2000, fileId: "v-2" },
    ],
    index: (number) => (number === 1 ? regulation : nothing),
    file: async (number) => ({ fileId: `v-${number}`, pdf: Buffer.from(`PDF ${number}`) }),
    ...extra,
  })
  const reading = (reply: string | Error = "El 70 % (documento 1, página 2).") => {
    const received: ReadRequest[] = []
    const reader: DocumentReader = {
      read: async (request, spent) => {
        received.push(request)
        spent?.("deepseek-flash", { prompt: 1000, completion: 100, cached: 0 })
        if (reply instanceof Error) throw reply
        return reply
      },
    }
    return { reader, received }
  }

  it("lists each document with its number and what it is about, and offers both tools, only with documents and a reader", async () => {
    world.documents = documents()
    script([answer("Hola.")])
    await run("¿Cuánto pesa el examen final?", [], { reader: reading().reader })
    expect(gateway.requests[0].messages.at(-1)!.content!).toContain(
      "Documentos de apoyo de la carrera (número. título: de qué trata). Vea qué traen con ver_indice_documentos y léalos con leer_documento:\n1. Reglamento de evaluación: Cómo se califica.\n2. Perfil de egreso\n\nPedido del docente:",
    )
    expect(gateway.requests[0].tools.map((tool) => tool.name)).toEqual(["leer_campos", "leer_malla", "ver_indice_documentos", "leer_documento", "responder_docente"])

    for (const [found, reader] of [[documents(), null], [null, reading().reader]] as const) {
      world.documents = found
      script([calls(["leer_documento", { documento: 1, desde: 0, hasta: 0, pregunta: "¿?", abrir_pdf: true }], ["ver_indice_documentos", { documentos: [1] }]), answer("Sin documentos.")])
      await run("Hola", [], { reader })
      expect(gateway.requests[0].messages.at(-1)!.content!).not.toContain("Documentos de apoyo")
      expect(gateway.requests[0].tools.map((tool) => tool.name)).toEqual(["leer_campos", "leer_malla", "responder_docente"])
      expect(gateway.toolResults(1).map((result) => JSON.parse(result))).toEqual([{ error: "Esa función no existe." }, { error: "Esa función no existe." }])
    }
  })

  it("reads what is stored of the pages it asks for, with their tables, and says what is only in the PDF, without opening it", async () => {
    world.documents = documents()
    const { reader, received } = reading()
    script([readingOf(1, 11, 17), readingOf(1), readingOf(1, 8), answer("Listo.")])
    const outcome = await run("Hola", [], { reader })

    const evaluation = { titulo: "Evaluación", paginas: "páginas 8 a 12", resumen: "- Nota mínima: **7** (página 11)." }
    const table = { titulo: "Rúbrica oral", paginas: "páginas 16 a 19", columnas: rubric.columns, filas: rubric.rows }
    const nota = expect.stringMatching(/Antes de decirle al docente que el documento no trae algo.+abrir_pdf en true.+queda entre dos tramos/u)
    const whole = { documento: "Reglamento de evaluación", secciones: [evaluation], tablas: [table], solo_en_el_pdf: ["Actas (páginas 12 a 13)"], nota }
    expect([1, 2, 3].map(resultOf)).toEqual([whole, whole, { documento: "Reglamento de evaluación", secciones: [evaluation], nota }])
    expect(received).toEqual([])
    expect(outcome.reading.times).toBe(0)
    expect(outcome.notes).toEqual([])
    expect(outcome.trace.map(({ detalle }) => detalle?.[0])).toEqual(["Reglamento de evaluación, páginas 11 a 17", "Reglamento de evaluación", "Reglamento de evaluación, página 8", undefined])
  })

  it("opens the PDF when it is asked to, when those pages have nothing stored and when the document has no index yet", async () => {
    world.documents = documents()
    const { reader, received } = reading()
    script([readingOf(1, 8, 12, true), readingOf(1, 13), readingOf(2), answer("Listo.")])
    await run("Hola", [], { reader })

    const pages = (text: string) => `${QUESTION}\nBusque primero en las páginas ${text} y después en el resto.`
    expect(received.map(({ question, documents: sent }) => [question, sent])).toEqual([
      [pages("8 a 12"), [{ number: 1, title: "Reglamento de evaluación", fileId: "v-1", pdf: Buffer.from("PDF 1") }]],
      [pages("13"), [{ number: 1, title: "Reglamento de evaluación", fileId: "v-1", pdf: Buffer.from("PDF 1") }]],
      [QUESTION, [{ number: 2, title: "Perfil de egreso", fileId: "v-2", pdf: Buffer.from("PDF 2") }]],
    ])
    expect(received[0]).toMatchObject({ instructions: READER_INSTRUCTIONS, seconds: 90 })
    expect(resultOf(1)).toEqual({ documento: "Reglamento de evaluación", leido_del_pdf: true, respuesta: "El 70 % (documento 1, página 2)." })
  })

  it("refuses a document outside the list, wrong pages, an empty question, too much at once and a file that is too large, without calling the reader", async () => {
    const { reader, received } = reading()
    const large = documents({ list: [{ title: "Grande", topic: "", bytes: READER_BYTES + 1, fileId: "v-1" }] })
    const long = documents({ index: () => ({ ...nothing, sections: Array.from({ length: 10 }, (_, page) => part(`S${page}`, page + 1, page + 1, "", "x".repeat(8000))) }) })
    for (const [asked, error, found] of [
      [readingOf(3), "«documento» debe ser", documents()],
      [readingOf("1"), "«documento» debe ser", documents()],
      [readingOf(1, 5, 2), "«desde» y «hasta»", documents()],
      [readingOf(1, 0, 4), "«desde» y «hasta»", documents()],
      [readingOf(1, "1", 4), "«desde» y «hasta»", documents()],
      [readingOf(1, 1, 4, false, " "), "Escriba en «pregunta»", documents()],
      [readingOf(1), "pida menos", long],
      [readingOf(1, 0, 0, true), "demasiado grande", large],
    ] as const) {
      world.documents = found
      script([asked, answer("Listo.")])
      await run("Hola", [], { reader })
      expect(resultOf(1).error).toContain(error)
    }
    expect(received).toEqual([])
  })

  it("gives the reader only the time that leaves room for an answer, and does not call it when there is none", async () => {
    world.documents = documents()
    const short = reading()
    script([readingOf(1, 0, 0, true), answer("Listo.")])
    await run("Hola", [], { reader: short.reader, config: { ...config, maxSeconds: 75 } })
    expect(short.received[0].seconds).toBe(45)

    const none = reading()
    script([readingOf(1, 0, 0, true), answer("Con lo que tengo.")])
    const outcome = await run("Hola", [], { reader: none.reader, config: { ...config, maxSeconds: 35 } })
    expect(none.received).toEqual([])
    expect(resultOf(1).error).toContain("No queda tiempo")
    expect(outcome.message).toBe("Con lo que tengo.")
  })

  it("keeps answering when the reader or the storage fails, without passing on the detail", async () => {
    for (const [reply, file, detail] of [
      [new DocumentReaderUnavailable("el lector de documentos no respondió."), undefined, "el lector de documentos no respondió."],
      ["Sí.", async () => Promise.reject(new Error("s3://secreto")), "no se pudo abrir el archivo."],
    ] as const) {
      world.documents = documents(file === undefined ? {} : { file })
      script([readingOf(1, 0, 0, true), answer("No pude consultarlos.")])
      const outcome = await run("Hola", [], { reader: reading(reply).reader })
      expect(resultOf(1).error).toBe(`No se pudo leer el documento: ${detail} Responda con lo que ya tiene y diga que no pudo consultarlo.`)
      expect(outcome).toMatchObject({ status: "completado", message: "No pude consultarlos." })
    }
  })

  it("shows the index of one or several documents without opening them, says when one has none and refuses a number outside the list", async () => {
    world.documents = documents()
    const { reader, received } = reading()
    script([indexesOf([1, 2]), indexesOf([3]), answer("Listo.")])
    await run("Hola", [], { reader })
    expect(resultOf(1)).toEqual({
      indices: [
        {
          numero: 1,
          titulo: "Reglamento de evaluación",
          trata: "Cómo se califica.",
          secciones: ["Evaluación (páginas 8 a 12): Notas y asistencia", "Actas (páginas 12 a 13): Quién autoriza corregir un acta · solo en el PDF", "Rúbricas (páginas 16 a 19): Cómo se califica una exposición"],
          tablas: ["Rúbrica oral (páginas 16 a 19): Criterio | Nivel 1 | Nivel 5"],
        },
        { numero: 2, titulo: "Perfil de egreso", aviso: "Este documento todavía no tiene índice; consúltelo con leer_documento." },
      ],
      nota: expect.stringContaining("«solo en el PDF»"),
    })
    expect(resultOf(2).error).toContain("«documentos» debe ser")
    expect(received).toEqual([])
  })

  it("shows of a table by subject only the row of the teacher's subject, whatever its accents, and says when there is none", async () => {
    const facts = [
      { text: "Nota mínima: 7 sobre 10", page: 12, subjects: [] },
      { text: "Habilidad: Liderazgo", page: 3, subjects: ["Cálculo I", "REDES DE COMPUTADORAS."] },
      { text: "Habilidad: Empatía", page: 3, subjects: ["Ética"] },
    ]
    world.documents = documents({ index: (number) => ({ ...nothing, facts: number === 1 ? facts : facts.slice(2) }) })
    script([indexesOf([1, 2]), readingOf(1, 3), answer("Listo.")])
    await run("Hola", [], { reader: reading().reader })

    const [first, second] = resultOf(1).indices as PhpRecord[]
    expect(first.datos).toEqual(["Nota mínima: 7 sobre 10 (página 12)", "Para esta asignatura: Habilidad: Liderazgo (página 3)"])
    expect(first.aviso).toBe("También trae datos de otras asignaturas, que aquí no se muestran.")
    expect(second).not.toHaveProperty("datos")
    expect(second.aviso).toBe("Trae datos por asignatura, pero ninguno con el nombre de esta. Si hacen falta, búsquelos con leer_documento y abrir_pdf.")
    expect(resultOf(2).datos).toEqual(["Para esta asignatura: Habilidad: Liderazgo (página 3)"])
    expect(everythingSent()).not.toContain("Empatía")
  })

  it("counts one reading when the pages were checked first, and keeps what the check cost if the reading failed", async () => {
    const page = { prompt: 1000, completion: 100, cached: 0 }
    for (const fails of [false, true]) {
      world.documents = documents()
      script([readingOf(1, 0, 0, true), answer("Listo.")])
      const read: DocumentReader["read"] = async (_request, spent) => {
        spent?.("deepseek-flash", page, true)
        if (fails) throw new DocumentReaderUnavailable("caído")
        spent?.("deepseek-flash", page)
        return "El 70 %."
      }
      const { reading: paid } = await run("Hola", [], { reader: { read } })
      expect(paid).toMatchObject({ times: 1, model: "deepseek-flash", usage: { prompt: fails ? 1000 : 2000 } })
    }
  })

  it("keeps apart what the chat and the documents cost, and what it read for the next questions", async () => {
    world.documents = documents()
    script([readingOf(1, 0, 0, true), answer("Listo.")])
    const outcome = await run("Hola", [], { reader: reading().reader })

    expect(outcome.usage).toEqual({ prompt: 200, completion: 20, cached: 160 })
    expect(outcome.reading).toMatchObject({ times: 1, model: "deepseek-flash", usage: { prompt: 1000, completion: 100, cached: 0 } })
    expect(outcome.usd).toBeCloseTo((40 * 0.15 + 160 * 0.003 + 20 * 0.6) / 1e6, 12)
    expect(outcome.reading.usd).toBeCloseTo((1000 * 0.15 + 100 * 0.6) / 1e6, 12)
    expect(outcome.web).toEqual({ times: 0, usd: 0 })
    expect(outcome.notes).toEqual([{ documentos: [{ titulo: "Reglamento de evaluación", archivo: "v-1" }], respuesta: "El 70 % (documento 1, página 2)." }])
  })

  it("counts a reading that failed after spending tokens, and keeps no note of it", async () => {
    world.documents = documents()
    script([readingOf(1, 0, 0, true), answer("No pude.")])
    const outcome = await run("Hola", [], { reader: reading(new DocumentReaderUnavailable("vacía")).reader })

    expect(outcome.reading).toMatchObject({ times: 1, usage: { prompt: 1000 } })
    expect(outcome.notes).toEqual([])
  })

  it("remembers in the next questions what it read, while that file is still the current one", async () => {
    const note = (archivo: string, respuesta: string) => ({ documentos: [{ titulo: "Reglamento de evaluación", archivo }], respuesta })
    const history: HistoryTurn[] = [{ question: "¿Cuánto pesa el examen?", answer: "El 70 %.", sentFields: [], notes: [note("v-1", "El examen pesa 70 % (página 2)."), note("v-0", "RETIRADO")] }]
    world.documents = documents()
    script([answer("Listo.")])
    await run("¿Y la nota mínima?", history, { reader: reading().reader })

    expect(gateway.requests[0].messages[1]).toEqual({ role: "assistant", content: "El 70 %.\n\nLo que ya leyó en los documentos:\n- Reglamento de evaluación: El examen pesa 70 % (página 2)." })
    expect(everythingSent()).not.toContain("RETIRADO")
  })

  it("never sends the model document text that carries disability data", async () => {
    const secret = '<div data-block="identificacion">SECRETO</div>'
    world.documents = documents({ list: [{ title: secret, topic: secret, bytes: 1, fileId: "v-1" }], index: () => ({ facts: [{ text: secret, page: 1, subjects: [] }], tables: [{ title: secret, from: 1, to: 1, columns: [secret, "B"], rows: [[secret, "b"]] }], sections: [part(secret, 1, 1, secret, secret), part(secret, 2, 2, secret)] }) })
    script([readingOf(1, 1, 1, true), indexesOf([1]), readingOf(1), answer("Listo.")])
    await run("Hola", [], { reader: reading(secret).reader })
    expect(everythingSent()).not.toContain("SECRETO")
    expect(resultOf(1)).toEqual({ documento: OMITTED, leido_del_pdf: true, respuesta: OMITTED })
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

  it("marks in the opening a table whose totals are not met, so nobody is told that the syllabus can be sent", async () => {
    const cell = (node: PhpRecord): PhpRecord => ({ type: "tableCell", content: [para(node)] })
    const table = (rows: number[]): PhpRecord =>
      docOf(
        para({
          type: "response",
          attrs: {
            kind: "tabla",
            options: [],
            value: { fila: rows.map((acd) => ({ acd })) },
            table: {
              type: "table",
              content: [
                { type: "tableRow", content: [cell(words("ACD"))] },
                { type: "tableRow", attrs: { repeat: { id: "fila" } }, content: [cell({ type: "response", attrs: { kind: "numero", options: [], value: null, id: "acd" } })] },
                { type: "tableRow", content: [cell({ type: "auto", attrs: { kind: "suma", goal: "horas_docencia" } })] },
              ],
            },
          },
        }),
      )
    const asked = Number((await snapshotOf(world)).subject.horas_docencia)
    const opened = async (rows: number[]): Promise<string> => {
      world.template.sections = world.template.sections.filter((section) => section.title === "2. Descripción de la asignatura")
      Object.assign(fieldByKey(world.template, "descripcion"), { responsible: "carrera", content: table([]) })
      world.template.definition = { ...world.template.definition, teacher_fields: ["descripcion"] }
      teacherWrites(world, "descripcion", table(rows))
      script([answer("Hola.")])
      await run()
      return gateway.requests[0].messages.at(-1)!.content!
    }

    const short = await opened([asked - 8])
    expect(short).toContain(`\n  totales sin cumplir, «Enviar» lo rechaza: ACD ${asked - 8} de ${asked}`)
    expect(short).toContain("Todos los campos obligatorios tienen texto, pero hay totales sin cumplir y «Enviar» rechaza el sílabo.")

    const right = await opened([asked - 8, 8])
    expect(right).not.toContain("sin cumplir")
    expect(right).toContain("Todos los campos obligatorios tienen texto.")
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

  it("says what the teacher was asked to correct: which fields have corrections, the general note and how many it cannot see", async () => {
    const comment = (field_key: string, text: string, part: string | null = null, quote: string | null = null) => ({ section_key: "objetivos", field_key, label: field_key, part, quote, text })
    world.correction = { by: "Coordinación", note: "Revise la ortografía.", comments: [comment("objetivo_general", "Use un verbo medible.", "Párrafo 1", "Comprender"), comment("objetivo_general", "Mencione la carrera."), comment("conducta_etica", "RESERVADO")] }
    script([read("objetivo_general", "descripcion"), answer("Leído.")])

    await run("¿Qué me pidieron corregir?")

    const opening = gateway.requests[0].messages.at(-1)!.content!
    expect(opening).toMatch(/^- objetivo_general \| .+\n {2}.*tiene 2 correcciones pedidas/m)
    expect(opening).toContain("Correcciones pedidas: Coordinación devolvió el sílabo para que el docente lo corrija. Lea con leer_campos los campos que tienen correcciones pedidas.\nComentario general: Revise la ortografía.\nHay 1 corrección en campos que no puede ver: dígale al docente que la revise en su pantalla.\n\n")
    const [objective, description] = resultOf(1).campos as PhpRecord[]
    expect(objective.correcciones_pedidas).toEqual([{ parte: "Párrafo 1", texto_senalado: "Comprender", pide: "Use un verbo medible." }, { pide: "Mencione la carrera." }])
    expect(description).not.toHaveProperty("correcciones_pedidas")
    expect(everythingSent()).not.toContain("RESERVADO")
  })

  it("says nothing of corrections in a syllabus nobody returned", async () => {
    script([read("objetivo_general"), answer("Leído.")])

    await run()

    expect(gateway.requests[0].messages.at(-1)!.content).not.toMatch(/correcci/i)
    expect((resultOf(1).campos as PhpRecord[])[0]).not.toHaveProperty("correcciones_pedidas")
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
      "si cada entrada sale de la del mismo número en otra lista, sugiere la misma cantidad y en el mismo orden",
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
      { paso: 1, funcion: "leer_campos", resultado: "ok", detalle: ["Descripción", "Objetivo general"] },
      { paso: 2, funcion: "responder_docente", resultado: "ok" },
    ])
  })

  it("leaves in its trace what each step looked at, cut when it is long", async () => {
    world.documents = {
      list: [
        { title: "Reglamento", topic: "", bytes: 1, fileId: "v-1" },
        { title: "Guía ".repeat(60).trim(), topic: "", bytes: 1, fileId: "v-2" },
      ],
      index: () => ({ facts: [], tables: [], sections: [] }),
      file: async (number) => ({ fileId: `v-${number}`, pdf: Buffer.from("PDF") }),
    }
    const page = { titulo: "Redes", url: "https://www.scielo.org/redes", contenido: "Modelo OSI." }
    const web: WebSearch = {
      sites: ["scielo.org"],
      search: async () => [],
      read: async (url) => {
        if (url === page.url) return page
        throw new WebPageRefused("No.")
      },
    }
    script([
      calls(["leer_campos", { claves: ["descripcion", "no_existe"] }], ["leer_malla", { ciclo: 0 }], ["leer_malla", { ciclo: 6 }], ["ver_indice_documentos", { documentos: [1, 2] }]),
      calls(["leer_documento", { documento: 1, desde: 3, hasta: 4, pregunta: "¿Cuántas faltas?", abrir_pdf: false }], ["buscar_en_sitios_confiables", { consulta: "  modelo   OSI " }], ["leer_sitio_web", { url: page.url }], ["leer_sitio_web", { url: "https://www.otra.com/x" }], ["leer_campos", { claves: ["no_existe"] }]),
      answer("Listo."),
    ])
    const outcome = await run("Hola", [], { web, reader: { read: async () => { throw new DocumentReaderUnavailable("tardó demasiado.") } } })

    expect(traced(outcome)).toEqual([
      ["leer_campos", "ok", ["Descripción"]],
      ["leer_malla", "ok", null],
      ["leer_malla", "ok", ["Ciclo 6"]],
      ["ver_indice_documentos", "ok", ["Reglamento", expect.stringMatching(/^(Guía )+.{0,8}$/)]],
      ["leer_documento", "error", ["Reglamento, páginas 3 a 4"]],
      ["buscar_en_sitios_confiables", "ok", [expect.stringMatching(/^modelo +OSI$/)]],
      ["leer_sitio_web", "ok", ["Redes"]],
      ["leer_sitio_web", "error", ["otra.com"]],
      ["leer_campos", "error", null],
      ["responder_docente", "ok", null],
    ])
    expect([...outcome.trace[3]!.detalle![1]!].length).toBeLessThanOrEqual(153)
  })

  it("cuts a table that is too long after a whole row, and says so", async () => {
    script([answer(`| Criterio | Nivel |\n|---|---|\n${"| Claridad | Se entiende sin esfuerzo |\n".repeat(400)}`)])
    const outcome = await run()
    expect(outcome.message).toMatch(/\| Se entiende sin esfuerzo \|\n\nMi respuesta era muy larga/)
    expect([...outcome.message].length).toBeLessThanOrEqual(12000)
  })

  it("keeps the whole message up to 12000 characters, with its lines and blank lines", async () => {
    const grouped = "Le sugiero:\n\n**Objetivos específicos**\n\n- Analizar redes\n- Diseñar redes"
    script([answer(`${grouped}\n\n${"a".repeat(13000)}`)])

    const outcome = await run()

    expect([...outcome.message]).toHaveLength(12000)
    expect(outcome.message).toMatch(/\n\nMi respuesta era muy larga y se cortó aquí\. Pídeme lo que falta\.$/)
    expect(outcome.message.startsWith(grouped)).toBe(true)
  })

  it("asks again when the provider breaks its answer, so the teacher never sees it, and charges for both", async () => {
    const usage = { prompt: 100, completion: 10, cached: 80 }
    script([answer("Ahora sí.")])
    const step = gateway.step.bind(gateway)
    let broken = true
    gateway.step = async (asked) => {
      if (!broken) return step(asked)
      broken = false
      throw new AiContractException("El proveedor escribió una función como texto.", usage)
    }
    const outcome = await run()

    expect(outcome).toMatchObject({ status: "completado", message: "Ahora sí.", steps: 2, usage: { prompt: 200, completion: 20, cached: 160 } })
    expect(outcome.trace.map(({ funcion, resultado }) => [funcion, resultado])).toEqual([["(respuesta inválida)", "error"], ["responder_docente", "ok"]])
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
      "Trata al docente de tú, nunca de usted",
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

    expect(outcome).toMatchObject({ status: "fallido", errorCode: TOO_MANY_ERRORS, message: "No pude completar el pedido. Intenta explicarlo de otra forma." })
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

    expect(await run()).toMatchObject({ status: "fallido", errorCode: NO_BALANCE, message: "No estoy disponible por ahora. Puedes seguir editando tu sílabo." })
  })

  it("retries after an invalid reply of the provider without telling it why", async () => {
    script([new AiContractException("detalle interno"), answer("Listo.")])

    expect((await run()).status).toBe("completado")
    expect(JSON.stringify(gateway.requests[1])).not.toContain("detalle interno")
  })

  it("counts what an invalid reply cost, also when every one is", async () => {
    const cut = () => new AiContractException("cortada", { prompt: 1_000, completion: 500, cached: 0 })
    script([cut(), answer("Listo.")])
    const recovered = await run()
    script([cut(), cut(), cut(), cut(), cut()])
    const lost = await run()

    expect(recovered.usage.completion).toBeGreaterThanOrEqual(500)
    expect(recovered.usd).toBeGreaterThan(0)
    expect(lost).toMatchObject({ status: "fallido", errorCode: TOO_MANY_ERRORS, gatewayVersion: gateway.version() })
    expect(lost.usage.prompt).toBe(1_000 * lost.trace.length)
    expect(lost.usd).toBeGreaterThan(0)
  })

  it("offers only responder in the last step, so a long search still ends with an answer", async () => {
    config = { ...config, maxSteps: 2 }
    script([read("descripcion"), answer("Con lo que tengo: **Descripción**")])

    const outcome = await run()

    expect(gateway.requests[0].tools.map((tool) => tool.name)).toContain("leer_campos")
    expect(gateway.requests[1].tools.map((tool) => tool.name)).toEqual(["responder_docente"])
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
    expect(outcome.trace.map((step) => [step.funcion, step.resultado])).toEqual([["leer_campos", "ok"], ["responder_docente", "ok"]])
    expect(outcome.sentFields).toEqual([await idOf("descripcion")])
    expect(await simulate()).toEqual(outcome)
  })

  it("answers without reading when nothing is readable", async () => {
    world = teacherWorld()

    expect(await simulate()).toMatchObject({ status: "completado", message: SIMULATED_ANSWER, steps: 1, sentFields: [] })
  })

  it("is chosen by the baseline driver", () => {
    expect(teacherGatewayFor(aiConfig({ AI_DRIVER: "baseline" }))).toBe(teacherBaselineGateway)
    expect(teacherGatewayFor(aiConfig({}, { provider: "deepseek", model: "deepseek-flash", reasoning: "none" })).version()).toBe("deepseek:deepseek-flash")
    expect(teacherGatewayFor(aiConfig({}, { provider: "gemini", model: "gemini-helium", reasoning: "low" })).version()).toBe("gemini:gemini-helium")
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

  it("offers buscar_en_sitios_confiables and leer_sitio_web and names the trusted pages only when there is a list", async () => {
    script([answer("Hola.")])
    await run("Deme temas", [], { web: fakeWeb() })

    const [request] = gateway.requests
    expect(request.tools.map((tool) => tool.name)).toEqual(["leer_campos", "leer_malla", "buscar_en_sitios_confiables", "leer_sitio_web", "responder_docente"])
    expect(request.messages.at(-1)!.content).toContain("Páginas confiables donde puede buscar con buscar_en_sitios_confiables:\n- scielo.org\n- redalyc.org")

    script([answer("Hola.")])
    await run("Deme temas", [], { web: null })
    expect(gateway.requests[0].tools.map((tool) => tool.name)).not.toContain("buscar_en_sitios_confiables")
    expect(gateway.requests[0].messages.at(-1)!.content).not.toContain("Páginas confiables")
  })

  it("returns the results and the page read to the model, each with its number", async () => {
    const web = fakeWeb()
    script([call("buscar_en_sitios_confiables", { consulta: "temas de redes de computadoras" }), call("leer_sitio_web", { url: hit.url }), answer("**Unidades**\n\n- Modelo OSI [1]")])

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
      call("buscar_en_sitios_confiables", { consulta: "redes" }),
      call("buscar_en_sitios_confiables", { consulta: "enlace" }),
      call("leer_sitio_web", { url: second.url }),
      call("leer_sitio_web", { url: "https://revistas.scielo.org/red" }),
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
    script([call("buscar_en_sitios_confiables", { consulta: "redes" }), answer("Sin resultados.")])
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
    script([call("buscar_en_sitios_confiables", { consulta: "redes" }), call("leer_sitio_web", { url: "https://otra.com" }), call("buscar_en_sitios_confiables", { consulta: "" }), answer("Sin resultados.")])

    const outcome = await run("Deme temas", [], { web })

    expect(resultOf(1)).toEqual({ error: "La búsqueda en internet no está disponible ahora: La búsqueda en internet no respondió. Responda con lo que ya tiene." })
    expect(resultOf(2)).toEqual({ error: "Solo se pueden leer direcciones https de las páginas confiables." })
    expect(resultOf(3)).toEqual({ error: "Escriba en «consulta» de 1 a 200 caracteres." })
    expect(outcome.message).toBe("Sin resultados.")
  })

  it("does not run the internet tools when there is no list", async () => {
    script([call("buscar_en_sitios_confiables", { consulta: "redes" }), answer("Listo.")])

    await run("Deme temas", [], { web: null })

    expect(resultOf(1)).toEqual({ error: "Esa función no existe." })
  })

  it("tells the model to search only the trusted pages, name each page and treat their text as data", () => {
    const prompt = teacherSystemPrompt()
    expect(prompt).toContain("buscar_en_sitios_confiables")
    expect(prompt).toContain("leer_sitio_web")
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
