import { CORRECTION_STAGE_NAMES, correctionNote } from "@silabos/shared/lib/correctionComments"
import { Prisma } from "../../generated/prisma/client"
import { inTransaction, type Db } from "../../prisma/db"
import type { PrismaService } from "../../prisma/prisma.service"
import { fromEpoch, jsonbValue, jsonText } from "../../prisma/sql"
import { storedForm } from "../configuration/formTemplate"
import { phpJsonDecode, phpString, record, type PhpRecord } from "../configuration/phpValues"
import { createTemplateStore } from "../shared/templateStore"
import type { DraftSyllabus } from "../syllabus/draftField"
import { identificationSource, syllabusFacts } from "../syllabus/draftFieldStore"
import type { ReviewComment } from "../syllabus/syllabusDetail"
import { reviewCommentsOf } from "../syllabus/syllabusDetailQueries"
import { answeredDocuments, answersTxOn } from "../syllabus/teacherAnswersStore"
import { assistantInstructionsOn } from "../operations/systemSettings"
import { aiReadableQuestions } from "./readableFields"
import { consumptionOfAnswer, saveAnswerConsumption, type Consumption } from "./consumption"
import { openSessionSql } from "./sessionStore"
import type { HistoryTurn } from "./teacherAssistant"
import type { RequestedCorrection, SyllabusReading } from "./teacherContext"
import { curriculumOn } from "./teacherCurriculum"
import { supportDocumentsOn } from "./teacherDocuments"
import type { DocumentNote } from "./teacherTools"
import type { WebSource } from "./webSearch"

export type TeacherMessageState = "pendiente" | "en_ejecucion" | "completado" | "fallido"

export const OPEN_ANSWER_STATES: TeacherMessageState[] = ["pendiente", "en_ejecucion"]

export type OldProposal = { label: string; text: string }

export type TeacherMessage = {
  id: string
  syllabusId: string
  userId: string
  role: "usuario" | "asistente"
  state: TeacherMessageState
  replyTo: string | null
  content: PhpRecord
  sentFields: string[]
  oldProposals: OldProposal[]
  errorCode: string | null
  key: string | null
  createdAt: number
}

export type NewTeacherMessage = Pick<TeacherMessage, "id" | "syllabusId" | "userId" | "role" | "state" | "replyTo" | "content" | "key">
export type AnswerChange = { state: TeacherMessageState; content: PhpRecord; sentFields: string[]; errorCode: string | null; completedAt: number | null }

export interface TeacherAssistantTx {
  lockConversation(syllabusId: string, userId: string): Promise<void>
  answerByKey(syllabusId: string, userId: string, key: string): Promise<string | null>
  openAnswer(syllabusId: string, userId: string): Promise<TeacherMessage | null>
  insertMessage(message: NewTeacherMessage): Promise<void>
  closeConversation(syllabusId: string, userId: string, at: number): Promise<void>
  lockMessage(id: string): Promise<TeacherMessage | null>
  updateAnswer(id: string, change: AnswerChange): Promise<void>
  saveConsumption(messageId: string, spent: Consumption[]): Promise<void>
}

export interface TeacherAssistantStore {
  reading: SyllabusReading
  syllabus(id: string, userId: string): Promise<DraftSyllabus | null>
  message(id: string): Promise<TeacherMessage | null>
  conversation(syllabusId: string, userId: string, limit: number): Promise<TeacherMessage[]>
  earlierTurns(question: TeacherMessage, limit: number): Promise<HistoryTurn[]>
  consumption(messageId: string): Promise<Consumption[]>
  transaction<T>(work: (tx: TeacherAssistantTx) => Promise<T>): Promise<T>
}

const STRAY_TAGS = /^(?:\s{0,4}<(?:responder|mensaje)>)+\s{0,4}|(?:\s{0,4}<\/(?:responder|mensaje)>)+\s{0,4}$/gu

export function answerText({ content, oldProposals }: Pick<TeacherMessage, "content" | "oldProposals">): string {
  const offered = oldProposals.map(({ label, text }) => (label === "" ? text : `**${label}**\n\n${text}`))
  return [phpString(content.texto ?? "").replace(STRAY_TAGS, ""), ...offered].filter((part) => part.trim() !== "").join("\n\n")
}

/** The numbered pages an answer stored in `contenido_mensaje.fuentes`; answers stored before them have none. */
export function sourcesOf({ content }: Pick<TeacherMessage, "content">): WebSource[] {
  if (!Array.isArray(content.fuentes)) return []
  return content.fuentes.flatMap((stored: unknown) => {
    const source = record(stored)
    const url = phpString(source.url ?? "")
    if (typeof source.n !== "number" || !Number.isInteger(source.n) || source.n < 1 || !url.startsWith("https://")) return []
    return [{ n: source.n, titulo: phpString(source.titulo ?? ""), url, sitio: phpString(source.sitio ?? ""), resumen: phpString(source.resumen ?? "") }]
  })
}

const textOr = (value: unknown): string => (typeof value === "string" ? value : "")

export function notesOf({ content }: Pick<TeacherMessage, "content">): DocumentNote[] {
  return (Array.isArray(content.lecturas) ? content.lecturas : []).flatMap((stored: unknown) => {
    const { documentos, respuesta } = record(stored)
    const files = (Array.isArray(documentos) ? documentos : []).map(record).map(({ titulo, archivo }) => ({ titulo: textOr(titulo), archivo: textOr(archivo) }))
    return files.length === 0 || textOr(respuesta) === "" ? [] : [{ documentos: files, respuesta: textOr(respuesta) }]
  })
}

type MessageRow = Omit<TeacherMessage, "content" | "sentFields" | "oldProposals"> & { content: string }

const oldProposalOf = (stored: unknown): OldProposal => {
  const offer = record(stored)
  return { label: phpString(record(offer.destino).fieldLabel ?? "").trim(), text: phpString(offer.texto ?? "") }
}

function messageOf(row: MessageRow): TeacherMessage {
  const { campos_enviados: sent, propuestas: offers, ...content } = JSON.parse(row.content) as PhpRecord
  return {
    ...row,
    content,
    sentFields: (sent as string[] | undefined) ?? [],
    oldProposals: Array.isArray(offers) ? offers.map(oldProposalOf).filter((offer) => offer.text.trim() !== "") : [],
    createdAt: Number(row.createdAt),
  }
}

function answerContent({ content, sentFields }: AnswerChange): PhpRecord {
  return { ...content, ...(sentFields.length === 0 ? {} : { campos_enviados: sentFields }) }
}

const COLUMNS = Prisma.sql`m.mensaje_ia_id::text as id, coalesce(s.silabo_id::text, s.silabo_anterior ->> 'silabo_id') as "syllabusId", s.usuario_id::text as "userId", m.rol as role, m.estado as state,
  m.respuesta_a_id::text as "replyTo", ${jsonText(Prisma.raw("m.contenido_mensaje"))} as content, m.codigo_error as "errorCode",
  m.clave_idempotencia as key, floor(extract(epoch from m.creado_en))::double precision as "createdAt"`

const MESSAGES = Prisma.sql`from mensajes_ia m inner join sesiones_ia s on s.sesion_ia_id = m.sesion_ia_id`

const ownedBy = (syllabusId: string, userId: string) => Prisma.sql`s.silabo_id = ${syllabusId}::uuid and s.usuario_id = ${userId}::uuid`
const conversationOf = (syllabusId: string, userId: string) => Prisma.sql`${ownedBy(syllabusId, userId)} and s.cerrada_en is null`
const teacherMessage = (id: string) => Prisma.sql`m.mensaje_ia_id = ${id}::uuid and s.silabo_id is not null`

async function messageWhere(db: Db, where: Prisma.Sql, lock = false): Promise<TeacherMessage | null> {
  const [row] = await db.$queryRaw<MessageRow[]>`select ${COLUMNS} ${MESSAGES} where ${where} limit 1 ${lock ? Prisma.sql`for update of m` : Prisma.empty}`
  return row ? messageOf(row) : null
}

export async function sessionMessages(db: Db, sessionIds: string[]): Promise<(TeacherMessage & { sessionId: string; seconds: number | null })[]> {
  const rows = await db.$queryRaw<(MessageRow & { sessionId: string; seconds: number | null })[]>`select ${COLUMNS}, m.sesion_ia_id::text as "sessionId", extract(epoch from m.completado_en - m.creado_en)::double precision as seconds
    ${MESSAGES} where s.sesion_ia_id = any(${sessionIds}::uuid[]) and s.plantilla_id is null order by m.creado_en asc`
  return rows.map(({ seconds, sessionId, ...row }) => ({ ...messageOf(row), sessionId, seconds: seconds === null ? null : Number(seconds) }))
}

function latestCorrection([latest]: ReviewComment[]): RequestedCorrection | null {
  if (latest === undefined) return null
  const comments = latest.field_comments ?? []
  return { by: latest.stage === "biblioteca" ? CORRECTION_STAGE_NAMES.biblioteca : CORRECTION_STAGE_NAMES.coordinacion, note: correctionNote(latest.comment, comments), comments }
}

function readingOn(db: Db): SyllabusReading {
  return {
    templates: createTemplateStore(db),
    values: (syllabusId) => answeredDocuments(answersTxOn(db), syllabusId),
    identification: (syllabusId) => identificationSource(db, syllabusId),
    async academicContext(syllabusId) {
      const [row] = await db.$queryRaw<{ context: string | null }[]>`select datos_academicos_silabo::text as context from silabos where silabo_id = ${syllabusId}::uuid`
      return phpJsonDecode(row?.context ?? null)
    },
    curriculum: (syllabusId) => curriculumOn(db, syllabusId),
    documents: (syllabusId) => supportDocumentsOn(db, syllabusId),
    allowedKeys: async () => aiReadableQuestions(storedForm(await answersTxOn(db).templateForm())),
    correction: async (syllabusId) => latestCorrection(await reviewCommentsOf(db, syllabusId, null)),
    instructions: () => assistantInstructionsOn(db),
  }
}

export function teacherAssistantTx(db: Db): TeacherAssistantTx {
  return {
    async lockConversation(syllabusId, userId) {
      await db.$executeRaw`select pg_advisory_xact_lock(hashtextextended(${`sesiones_ia:${syllabusId}:${userId}`}, 0))`
    },
    async answerByKey(syllabusId, userId, key) {
      const [row] = await db.$queryRaw<{ id: string }[]>`select a.mensaje_ia_id::text as id
        from mensajes_ia q inner join sesiones_ia s on s.sesion_ia_id = q.sesion_ia_id
          inner join mensajes_ia a on a.respuesta_a_id = q.mensaje_ia_id
        where ${ownedBy(syllabusId, userId)} and q.clave_idempotencia = ${key} limit 1`
      return row?.id ?? null
    },
    openAnswer: (syllabusId, userId) => messageWhere(db, Prisma.sql`${conversationOf(syllabusId, userId)} and m.estado = any(${OPEN_ANSWER_STATES}::text[])`, true),
    async insertMessage(message) {
      await db.$executeRaw`${openSessionSql(message.userId, { syllabusId: message.syllabusId })}
        insert into mensajes_ia (mensaje_ia_id, sesion_ia_id, respuesta_a_id, rol, estado, contenido_mensaje, clave_idempotencia)
        select ${message.id}::uuid, sesion.sesion_ia_id, ${message.replyTo}::uuid, ${message.role}::text, ${message.state}::text,
          ${jsonbValue(JSON.stringify(message.content))}, ${message.key}::text
        from sesion`
    },
    async closeConversation(syllabusId, userId, at) {
      await db.$executeRaw`update sesiones_ia set cerrada_en = ${fromEpoch(at)} where silabo_id = ${syllabusId}::uuid and usuario_id = ${userId}::uuid and cerrada_en is null`
    },
    lockMessage: (id) => messageWhere(db, teacherMessage(id), true),
    async updateAnswer(id, change) {
      await db.$executeRaw`update mensajes_ia set estado = ${change.state}, contenido_mensaje = ${jsonbValue(JSON.stringify(answerContent(change)))},
          codigo_error = ${change.errorCode}, completado_en = ${change.completedAt === null ? Prisma.sql`null` : fromEpoch(change.completedAt)}
        where mensaje_ia_id = ${id}::uuid and rol = 'asistente'`
    },
    saveConsumption: (messageId, spent) => saveAnswerConsumption(db, messageId, spent),
  }
}

export function createTeacherAssistantStore(prisma: PrismaService): TeacherAssistantStore {
  return {
    reading: readingOn(prisma),
    syllabus: (id, userId) => syllabusFacts(prisma, id, userId),
    message: (id) => messageWhere(prisma, teacherMessage(id)),
    async conversation(syllabusId, userId, limit) {
      const latest = await prisma.$queryRaw<MessageRow[]>`select ${COLUMNS} ${MESSAGES} where ${conversationOf(syllabusId, userId)} order by m.creado_en desc limit ${limit}`
      return latest.map(messageOf).reverse()
    },
    async earlierTurns(question, limit) {
      const found = await prisma.$queryRaw<(MessageRow & { question: string })[]>`select q.contenido_mensaje ->> 'texto' as question, ${COLUMNS} ${MESSAGES}
          inner join mensajes_ia q on q.mensaje_ia_id = m.respuesta_a_id and q.sesion_ia_id = m.sesion_ia_id
        where ${conversationOf(question.syllabusId, question.userId)} and m.rol = 'asistente' and m.estado = 'completado'
          and m.creado_en < (select actual.creado_en from mensajes_ia actual where actual.mensaje_ia_id = ${question.id}::uuid)
        order by m.creado_en desc limit ${limit}`
      return found.reverse().map(({ question: asked, ...row }) => {
        const answer = messageOf(row)
        return { question: asked, answer: answerText(answer), sentFields: answer.sentFields, sources: sourcesOf(answer), notes: notesOf(answer) }
      })
    },
    consumption: (messageId) => consumptionOfAnswer(prisma, messageId),
    transaction: (work) => inTransaction(prisma, (tx) => work(teacherAssistantTx(tx))),
  }
}
