// @vitest-environment node
import { describe, expect, it } from "vitest"
import { Prisma } from "../../generated/prisma/client"
import { TRANSACTION_OPTIONS, type Db } from "../../prisma/db"
import type { PrismaService } from "../../prisma/prisma.service"
import { answerText, createTeacherAssistantStore, sourcesOf, teacherAssistantTx } from "./teacherAssistantStore"

const SYLLABUS = "50000000-0000-4000-8000-000000000001"
const TEACHER = "d0000000-0000-4000-8000-000000000001"
const MESSAGE = "b0000000-0000-4000-8000-000000000001"
const FIELD = "f0000000-0000-4000-8000-000000000001"
const question = { id: MESSAGE, syllabusId: SYLLABUS, userId: TEACHER, role: "usuario" as const, state: "completado" as const, replyTo: null, content: {}, sentFields: [], oldProposals: [], errorCode: null, key: "k", createdAt: 0 }

function recordingDb(reply: (query: Prisma.Sql) => unknown[] = () => []) {
  const queries: Prisma.Sql[] = []
  const record = (query: TemplateStringsArray | Prisma.Sql, ...values: unknown[]) => {
    const sql = query instanceof Prisma.Sql ? query : Prisma.sql(query, ...values)
    queries.push(sql)
    return sql
  }
  const db = {
    $queryRaw: async (query: TemplateStringsArray | Prisma.Sql, ...values: unknown[]) => reply(record(query, ...values)),
    $executeRaw: async (query: TemplateStringsArray | Prisma.Sql, ...values: unknown[]) => (record(query, ...values), 1),
  }
  return { db: db as unknown as Db, queries }
}

const text = (query: Prisma.Sql) => query.text.replace(/\s+/g, " ").trim()
const target = (space: number | null, fieldLabel = "Descripción") => ({ kind: space === null ? "campo" : "espacio", space, fieldKey: "descripcion", fieldLabel })
const offer = (id: string, texto: string, space: number | null, extra: Record<string, unknown> = {}) => ({ id, campo_id: FIELD, destino: target(space), texto, fundamento: "Los datos.", ...extra })
const answerRow = (id: string, content: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  id, syllabusId: SYLLABUS, userId: TEACHER, role: "asistente", state: "completado", replyTo: MESSAGE, content: JSON.stringify(content), errorCode: null, key: null, createdAt: 10, ...extra,
})

describe("teacher assistant store", () => {
  it("reads conversations only by syllabus and teacher together, from the two AI tables", async () => {
    const { db, queries } = recordingDb()
    const store = createTeacherAssistantStore(db as PrismaService)
    const tx = teacherAssistantTx(db)

    await store.conversation(SYLLABUS, TEACHER, 100)
    await store.earlierTurns(question, 6)
    await tx.answerByKey(SYLLABUS, TEACHER, "k")
    await tx.openAnswer(SYLLABUS, TEACHER)

    expect(queries).toHaveLength(4)
    for (const query of queries) {
      expect(text(query)).toMatch(/s\.silabo_id = \$\d+::uuid and s\.usuario_id = \$\d+::uuid/)
      expect(text(query)).toContain("sesiones_ia s")
      expect(text(query)).toContain("mensajes_ia ")
      expect(query.values).toEqual(expect.arrayContaining([SYLLABUS, TEACHER]))
    }
  })

  it("reads the latest correction, as the teacher sees it, without the name of who asked for it", async () => {
    const comment = { section_key: "objetivos", field_key: "objetivo_general", label: "Objetivo general", part: null, quote: null, text: "Use un verbo medible." }
    const row = (stage: string, justification: string, comments: unknown[] | null) => ({ stage, comment: justification, commented_at: "2026-12-20T10:00:00Z", commented_by: "Hernán Salazar Ortiz", revision_number: 2, field_comments: comments === null ? null : JSON.stringify(comments) })
    const latest = async (...rows: unknown[]) => {
      const { db, queries } = recordingDb(() => rows)
      const found = await createTeacherAssistantStore(db as PrismaService).reading.correction(SYLLABUS)
      expect(text(queries[0])).toContain("order by revisiones_silabo.correccion_solicitada_en desc")
      return found
    }

    expect(await latest(row("coordinacion", "Objetivo general: Use un verbo medible.", [comment]), row("biblioteca", "Falta el ISBN.", null))).toEqual({ by: "Coordinación", note: null, comments: [comment] })
    expect(await latest(row("biblioteca", "Básica, libro 1: falta el ISBN", null))).toEqual({ by: "Biblioteca", note: "Básica, libro 1: falta el ISBN", comments: [] })
    expect(await latest()).toBeNull()
  })

  it("takes a transaction lock for one teacher in one syllabus", async () => {
    const { db, queries } = recordingDb()

    await teacherAssistantTx(db).lockConversation(SYLLABUS, TEACHER)

    expect(text(queries[0])).toBe("select pg_advisory_xact_lock(hashtextextended($1, 0))")
    expect(queries[0].values).toEqual([`sesiones_ia:${SYLLABUS}:${TEACHER}`])
  })

  it("closes only the open session of that teacher in that syllabus, so the next message opens another", async () => {
    const { db, queries } = recordingDb()

    await teacherAssistantTx(db).closeConversation(SYLLABUS, TEACHER, 1_800_000_000)

    expect(queries).toHaveLength(1)
    expect(text(queries[0])).toMatch(/^update sesiones_ia set cerrada_en = .+ where silabo_id = \$\d+::uuid and usuario_id = \$\d+::uuid and cerrada_en is null$/)
    expect(queries[0].values).toEqual(expect.arrayContaining([SYLLABUS, TEACHER]))
  })

  it("opens or reuses the session of that teacher in that syllabus when it stores a message", async () => {
    const { db, queries } = recordingDb()

    await teacherAssistantTx(db).insertMessage({ id: MESSAGE, syllabusId: SYLLABUS, userId: TEACHER, role: "usuario", state: "completado", replyTo: null, content: { texto: "Hola" }, key: "k" })

    expect(queries).toHaveLength(1)
    expect(text(queries[0])).toMatch(/^with sesion as \( insert into sesiones_ia \(sesion_ia_id, usuario_id, silabo_id\) .*on conflict \(usuario_id, silabo_id\) where cerrada_en is null do update .*returning sesion_ia_id\) insert into mensajes_ia /)
    expect(queries[0].values).toEqual([TEACHER, SYLLABUS, MESSAGE, null, "usuario", "completado", '{"texto":"Hola"}', "k"])
  })

  it("keeps the sent fields inside the content of the answer, never of a question, and stores no proposals", async () => {
    const { db, queries } = recordingDb()
    const tx = teacherAssistantTx(db)

    await tx.updateAnswer(MESSAGE, { state: "completado", content: { texto: "Listo." }, sentFields: [FIELD], errorCode: null, completedAt: 1_800_000_000 })
    await tx.lockMessage(MESSAGE)

    expect(text(queries[0])).toMatch(/^update mensajes_ia set .* where mensaje_ia_id = \$\d+::uuid and rol = 'asistente'$/)
    expect(JSON.parse(String(queries[0].values[1]))).toEqual({ texto: "Listo.", campos_enviados: [FIELD] })
    expect(queries[0].values.filter((_value, index) => index !== 1)).toEqual(["completado", null, 1_800_000_000, MESSAGE])
    expect(text(queries[1])).toMatch(/for update of m$/)
  })

  it("adds nothing to the content of an answer without sent fields", async () => {
    const { db, queries } = recordingDb()

    await teacherAssistantTx(db).updateAnswer(MESSAGE, { state: "fallido", content: { texto: "", error: "No" }, sentFields: [], errorCode: "x", completedAt: null })

    expect(JSON.parse(String(queries[0].values[1]))).toEqual({ texto: "", error: "No" })
  })

  it("reads a message with the proposals an earlier version stored and its sent fields apart from its text", async () => {
    const entry = offer("e2", "Comparar protocolos", 2, { destino: { kind: "entrada", space: 2, fieldKey: "objetivos_especificos", fieldLabel: "Objetivo 2 de Objetivos específicos" } })
    const { db } = recordingDb(() => [answerRow("m1", { texto: "Listo.", campos_enviados: [FIELD], propuestas: [offer("e1", "Uno", null, { estado: "aceptada" }), entry] })])

    const message = await createTeacherAssistantStore(db as PrismaService).message("m1")

    expect(message).toMatchObject({
      content: { texto: "Listo." },
      sentFields: [FIELD],
      oldProposals: [
        { label: "Descripción", text: "Uno" },
        { label: "Objetivo 2 de Objetivos específicos", text: "Comparar protocolos" },
      ],
    })
    expect(message!.content).not.toHaveProperty("propuestas")
  })

  it("writes each earlier proposal after the text of its answer, as a bold title and its text, in groups apart", () => {
    const answer = { content: { texto: "Le propongo esto." }, oldProposals: [{ label: "Descripción", text: "Estudia redes.\n- Capa física" }, { label: "Objetivo 2 de Objetivos específicos", text: "Comparar protocolos" }] }

    expect(answerText(answer)).toBe("Le propongo esto.\n\n**Descripción**\n\nEstudia redes.\n- Capa física\n\n**Objetivo 2 de Objetivos específicos**\n\nComparar protocolos")
    expect(answerText({ content: { texto: "Solo texto." }, oldProposals: [] })).toBe("Solo texto.")
    for (const texto of ["<responder>\nHola, **docente**.\n</responder>", "<responder><mensaje>\n\nHola, **docente**.</mensaje>\n</responder>\n", "Hola, **docente**.\n</mensaje>"]) {
      expect(answerText({ content: { texto }, oldProposals: [] })).toBe("Hola, **docente**.")
    }
    expect(answerText({ content: { texto: "La etiqueta <mensaje> va en medio." }, oldProposals: [] })).toBe("La etiqueta <mensaje> va en medio.")
    expect(answerText({ content: { texto: "" }, oldProposals: [{ label: "", text: "Sin campo" }] })).toBe("Sin campo")
  })

  it("reads the conversation oldest first, with every earlier proposal, also replaced ones, kept in its answer", async () => {
    const newestFirst = [
      answerRow("m2", { texto: "Dos", propuestas: [offer("e5", "Nueva", null)] }),
      answerRow("m1", { texto: "Uno", propuestas: [offer("e1", "Vieja", null), offer("e3", "Usada antes", null, { estado: "aceptada" })] }),
    ]
    const { db } = recordingDb(() => newestFirst)

    const messages = await createTeacherAssistantStore(db as PrismaService).conversation(SYLLABUS, TEACHER, 100)

    expect(messages.map((message) => [message.id, answerText(message)])).toEqual([
      ["m1", "Uno\n\n**Descripción**\n\nVieja\n\n**Descripción**\n\nUsada antes"],
      ["m2", "Dos\n\n**Descripción**\n\nNueva"],
    ])
  })

  it("hands the model the earlier answers with the proposals they carried, as the same text, and the fields that were sent", async () => {
    const { db } = recordingDb(() => [
      { ...answerRow("m2", { texto: "Segunda" }), question: "Otra vez" },
      { ...answerRow("m1", { texto: "Primera", campos_enviados: [FIELD], propuestas: [offer("e1", "Vieja", null)] }), question: "Mejore" },
    ])

    expect(await createTeacherAssistantStore(db as PrismaService).earlierTurns(question, 6)).toEqual([
      { question: "Mejore", answer: "Primera\n\n**Descripción**\n\nVieja", sentFields: [FIELD], sources: [], notes: [] },
      { question: "Otra vez", answer: "Segunda", sentFields: [], sources: [], notes: [] },
    ])
  })

  it("reads the pages each answer stored, numbered, and hands them to the model with its earlier answer", async () => {
    const pages = [
      { n: 1, titulo: "Redes", url: "https://scielo.org/redes", sitio: "scielo.org", resumen: "Capa física." },
      { n: 2, titulo: "Enlace", url: "https://www.redalyc.org/enlace", sitio: "redalyc.org", resumen: "Tramas." },
    ]
    const { db } = recordingDb(() => [{ ...answerRow("m1", { texto: "- Modelo OSI [1]", fuentes: [...pages, { n: "x", url: "javascript:alert(1)" }] }), question: "Deme temas" }])
    const store = createTeacherAssistantStore(db as PrismaService)

    expect(sourcesOf((await store.message("m1"))!)).toEqual(pages)
    expect(sourcesOf({ content: { texto: "Antes de las fuentes." } })).toEqual([])
    expect(await store.earlierTurns(question, 6)).toEqual([{ question: "Deme temas", answer: "- Modelo OSI [1]", sentFields: [], sources: pages, notes: [] }])
  })

  it("hands the model what it read in the documents with its earlier answer, leaving out malformed notes", async () => {
    const note = { documentos: [{ titulo: "Reglamento", archivo: "v-1" }], respuesta: "El examen pesa 70 % (página 2)." }
    const { db } = recordingDb(() => [{ ...answerRow("m1", { texto: "El 70 %.", lecturas: [note, { documentos: [], respuesta: "Sin documento" }, { documentos: note.documentos }, 5] }), question: "¿Cuánto pesa?" }])

    const [turn] = await createTeacherAssistantStore(db as PrismaService).earlierTurns(question, 6)

    expect(turn.notes).toEqual([note])
  })

  it("runs its writes with the shared transaction options", async () => {
    const calls: unknown[] = []
    const { db } = recordingDb()
    const prisma = { $transaction: async (work: (tx: Db) => Promise<unknown>, options: unknown) => (calls.push(options), work(db)) } as unknown as PrismaService

    await createTeacherAssistantStore(prisma).transaction(async (tx) => tx.lockMessage(MESSAGE))

    expect(calls).toEqual([TRANSACTION_OPTIONS])
  })
})
