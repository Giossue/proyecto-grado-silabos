import type { DraftSyllabus } from "../syllabus/draftField"
import { answerText, notesOf, OPEN_ANSWER_STATES, sourcesOf, type TeacherAssistantStore, type TeacherAssistantTx, type TeacherMessage } from "./teacherAssistantStore"
import type { Consumption } from "./consumption"
import type { SyllabusReading } from "./teacherContext"
import { SUBJECT_ID, teacherWorld, type TeacherWorld } from "./teacherTesting"

export const SYLLABUS_ID = "50000000-0000-4000-8000-000000000001"
export const OTHER_SYLLABUS_ID = "50000000-0000-4000-8000-000000000002"
export const CAREER_ID = "c0000000-0000-4000-8000-000000000001"

export type StoreWorld = TeacherWorld & {
  teachers: Map<string, string[]>
  facts: Omit<DraftSyllabus, "id" | "currentTeacher">
  version: number
  messages: TeacherMessage[]
  consumption: Map<string, Consumption[]>
  /** Message id → the closed session it belongs to; messages of the open session are absent. */
  closed: Map<string, number>
  deleted: Set<string>
  clock: number
}

export function storeWorld(userId: string, allowed: string[] = []): StoreWorld {
  return {
    ...teacherWorld(allowed),
    teachers: new Map([
      [SYLLABUS_ID, [userId]],
      [OTHER_SYLLABUS_ID, [userId]],
    ]),
    facts: {
      state: "borrador",
      careerId: CAREER_ID,
      convocationState: "en_curso",
      processState: "en_curso",
      dueOn: "2099-12-31",
      writtenByUser: true,
      hasLibrarySubmission: false,
      subjectId: SUBJECT_ID,
    },
    version: 3,
    messages: [],
    consumption: new Map(),
    closed: new Map(),
    deleted: new Set(),
    clock: 1_800_000_000,
  }
}

const copy = <T>(value: T): T => structuredClone(value)
const stored = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T
const open = (message: TeacherMessage) => message.role === "asistente" && OPEN_ANSWER_STATES.includes(message.state)

export function fakeTeacherStore(world: StoreWorld): TeacherAssistantStore {
  const reading: SyllabusReading = {
    templates: { template: async () => copy(world.template) },
    values: async () => copy(world.values),
    identification: async () => ({ context: copy(world.context), parallelCode: "A", parallelShift: "matutina", teachers: [], formation: null, campus: null, corequisites: null }),
    academicContext: async () => copy(world.context),
    curriculum: async () => copy(world.curriculum),
    documents: async () => world.documents,
    allowedKeys: async () => new Set(world.allowed),
    correction: async () => copy(world.correction ?? null),
  }
  const locks = new Map<string, Promise<void>>()
  const owned = (syllabusId: string, userId: string) => world.messages.filter((message) => message.syllabusId === syllabusId && message.userId === userId)
  const mine = (syllabusId: string, userId: string) => owned(syllabusId, userId).filter((message) => !world.closed.has(message.id))
  const found = <T extends { id: string }>(items: T[], id: string): T | null => copy(items.find((item) => item.id === id) ?? null)

  const transactionOn = (held: (() => void)[], writes: (() => void)[]): TeacherAssistantTx => {
    const write = (change: () => () => void) => writes.push(change())
    return {
      async lockConversation(syllabusId, userId) {
        const key = `${syllabusId}:${userId}`
        const previous = locks.get(key) ?? Promise.resolve()
        let release = () => {}
        locks.set(key, previous.then(() => new Promise<void>((resolve) => (release = resolve))))
        await previous
        held.push(() => release())
      },
      answerByKey: async (syllabusId, userId, key) => {
        await Promise.resolve()
        const question = owned(syllabusId, userId).find((message) => message.key === key)
        return question === undefined ? null : (world.messages.find((message) => message.replyTo === question.id)?.id ?? null)
      },
      openAnswer: async (syllabusId, userId) => {
        const result = copy(mine(syllabusId, userId).find(open) ?? null)
        await new Promise((resolve) => setTimeout(resolve, 1))
        return result
      },
      insertMessage: async (message) => {
        const row: TeacherMessage = { ...stored(message), sentFields: [], oldProposals: [], errorCode: null, createdAt: world.clock }
        if (open(row) && mine(row.syllabusId, row.userId).some(open)) throw new Error("mensajes_ia_pedido_abierto_unica")
        write(() => {
          world.messages.push(row)
          return () => void (world.messages = world.messages.filter((item) => item.id !== row.id))
        })
      },
      closeConversation: async (syllabusId, userId) => {
        const session = Math.max(0, ...world.closed.values()) + 1
        const ids = mine(syllabusId, userId).map((message) => message.id)
        write(() => {
          for (const id of ids) world.closed.set(id, session)
          return () => ids.forEach((id) => world.closed.delete(id))
        })
      },
      lockMessage: async (id) => found(world.messages, id),
      saveConsumption: async (messageId, spent) => {
        write(() => {
          const before = world.consumption.get(messageId)
          world.consumption.set(messageId, copy(spent))
          return () => void (before === undefined ? world.consumption.delete(messageId) : world.consumption.set(messageId, before))
        })
      },
      updateAnswer: async (id, change) => {
        write(() => {
          const before = copy(world.messages.find((message) => message.id === id)!)
          world.messages = world.messages.map((message) =>
            message.id === id ? { ...message, state: change.state, content: stored(change.content), sentFields: [...change.sentFields], errorCode: change.errorCode } : message,
          )
          return () => void (world.messages = world.messages.map((message) => (message.id === id ? before : message)))
        })
      },
    }
  }

  return {
    reading,
    syllabus: async (id, userId) =>
      world.teachers.has(id) && !world.deleted.has(id) ? { ...world.facts, id, currentTeacher: world.teachers.get(id)!.includes(userId) } : null,
    message: async (id) => found(world.messages, id),
    consumption: async (id) => copy(world.consumption.get(id) ?? []),
    conversation: async (syllabusId, userId, limit) => copy(mine(syllabusId, userId).slice(-limit)),
    earlierTurns: async (question, limit) => {
      const own = mine(question.syllabusId, question.userId)
      const position = own.findIndex((message) => message.id === question.id)
      const answers = own
        .slice(0, position)
        .filter((message) => message.role === "asistente" && message.state === "completado")
        .slice(-limit)
      return answers.map((answer) => ({
        question: String(own.find((message) => message.id === answer.replyTo)!.content.texto),
        answer: answerText(answer),
        sentFields: [...answer.sentFields],
        sources: sourcesOf(answer),
        notes: notesOf(answer),
      }))
    },
    async transaction(work) {
      const held: (() => void)[] = []
      const writes: (() => void)[] = []
      try {
        return await work(transactionOn(held, writes))
      } catch (error) {
        for (const undo of writes.reverse()) undo()
        throw error
      } finally {
        for (const release of held) release()
      }
    },
  }
}
