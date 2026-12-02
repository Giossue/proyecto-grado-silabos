// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest"
import { NOW } from "../auth/testing"
import { fakeNotificationTransaction, notificationWorld, recipient, type NotificationWorld } from "../notifications/testing"
import { openActiveCareers, openCareerInProgressProcess, type ConvocationWriteTx, type InProgressProcess } from "./convocationWrites"

const SOFTWARE = "c0000000-0000-4000-8000-000000000001"
const NETWORKS = "c0000000-0000-4000-8000-000000000002"
const EMPTY = "c0000000-0000-4000-8000-000000000003"
const PROCESS = "cd000000-0000-4000-8000-000000000001"
const PERIOD = "ce000000-0000-4000-8000-000000000001"
const TEACHER = "a0000000-0000-4000-8000-0000000000aa"
const OTHER_TEACHER = "a0000000-0000-4000-8000-0000000000bb"
const DUE_AT = Date.UTC(2026, 11, 11, 4, 59, 59) / 1000
const LABELS: Record<string, string> = { [SOFTWARE]: "Software", [NETWORKS]: "Redes", [EMPTY]: "Tecnologías de la Información" }
const OPENING = '{"completeProfilesOnly":true,"skipIncomplete":true,"allowEmpty":true}'

type Row = { id: string; careerId: string; processId: string; state: string }

let notices: NotificationWorld
let careers: string[]
let rows: Row[]
let inProgress: InProgressProcess | null
let teachers: Map<string, Map<string, number>>
let log: string[]

const convocationOf = (careerId: string) => `cc000000-0000-4000-8000-00000000000${careers.indexOf(careerId) + 1}`

function fakeTx(notifications: ConvocationWriteTx["notifications"]): ConvocationWriteTx {
  return {
    notifications,
    async generateConvocation(id, options) {
      log.push(`generate:${id}:${JSON.stringify(options ?? {})}`)
      return [...(teachers.get(id)?.values() ?? [])].reduce((sum, count) => sum + count, 0)
    },
    teacherSyllabusCounts: async ([id]) => teachers.get(id) ?? new Map(),
    activeCareerIds: async () => careers,
    careerHasConvocation: async (careerId, processId) => rows.some((row) => row.careerId === careerId && row.processId === processId),
    async createConvocation(careerId, processId) {
      const id = convocationOf(careerId)
      rows.push({ id, careerId, processId, state: "abierto" })
      log.push(`create:${careerId}`)
      return id
    },
    async lockConvocation(id) {
      const row = rows.find((candidate) => candidate.id === id)
      return row ? { id, careerId: row.careerId, careerLabel: LABELS[row.careerId], state: row.state, processState: inProgress?.state ?? "abierto", dueAt: DUE_AT } : null
    },
    lockInProgressProcess: async () => inProgress,
  }
}

const run = <T>(work: (tx: ConvocationWriteTx) => Promise<T>) => fakeNotificationTransaction(notices, NOW, (notifications) => work(fakeTx(notifications)))

beforeEach(() => {
  notices = notificationWorld({
    users: [recipient(TEACHER, { name: "Ana Pérez", email: "ana@ueb.edu.ec" }), recipient(OTHER_TEACHER, { name: "Luis Mora", email: "luis@ueb.edu.ec" })],
    periods: new Map([
      [`convocatoria:${"cc000000-0000-4000-8000-000000000001"}`, PERIOD],
      [`convocatoria:${"cc000000-0000-4000-8000-000000000002"}`, PERIOD],
    ]),
    emailEvents: ["convocatoria.abierta"],
  })
  careers = [SOFTWARE, NETWORKS, EMPTY]
  rows = []
  inProgress = { id: PROCESS, state: "abierto" }
  teachers = new Map([
    ["cc000000-0000-4000-8000-000000000001", new Map([[TEACHER, 2]])],
    ["cc000000-0000-4000-8000-000000000002", new Map([[OTHER_TEACHER, 1]])],
  ])
  log = []
})

describe("opening the process of every active career when Administration opens the period", () => {
  it("leaves each active career open, generates what can be generated and tells each teacher, even a career with nothing yet", async () => {
    const opened = await run((tx) => openActiveCareers(tx, { id: PROCESS, state: "abierto" }))
    expect(opened).toEqual([convocationOf(SOFTWARE), convocationOf(NETWORKS), convocationOf(EMPTY)])
    expect(rows.map((row) => [row.careerId, row.processId, row.state])).toEqual([
      [SOFTWARE, PROCESS, "abierto"],
      [NETWORKS, PROCESS, "abierto"],
      [EMPTY, PROCESS, "abierto"],
    ])
    expect(log.filter((entry) => entry.startsWith("generate:"))).toEqual([
      `generate:${convocationOf(SOFTWARE)}:${OPENING}`,
      `generate:${convocationOf(NETWORKS)}:${OPENING}`,
      `generate:${convocationOf(EMPTY)}:${OPENING}`,
    ])
    expect(notices.mails.map((mail) => [mail.to, mail.data])).toEqual([
      ["ana@ueb.edu.ec", expect.objectContaining({ title: "Tiene 2 sílabos por elaborar", body: "Se abrió el proceso de sílabos de Software; la entrega vence el 10 de diciembre de 2026, 23:59." })],
      ["luis@ueb.edu.ec", expect.objectContaining({ title: "Tiene un sílabo por elaborar", body: "Se abrió el proceso de sílabos de Redes; la entrega vence el 10 de diciembre de 2026, 23:59." })],
    ])
  })

  it("does not open a career twice", async () => {
    rows = [{ id: convocationOf(SOFTWARE), careerId: SOFTWARE, processId: PROCESS, state: "abierto" }]
    const opened = await run((tx) => openActiveCareers(tx, { id: PROCESS, state: "abierto" }))
    expect(opened).toEqual([convocationOf(NETWORKS), convocationOf(EMPTY)])
    expect(log).not.toContain(`create:${SOFTWARE}`)
    expect(notices.mails.map((mail) => mail.to)).toEqual(["luis@ueb.edu.ec"])
  })
})

describe("opening a career created or reactivated during a process", () => {
  it("opens it in the open process and generates its syllabi", async () => {
    careers = [SOFTWARE]
    expect(await run((tx) => openCareerInProgressProcess(tx, SOFTWARE))).toBe(convocationOf(SOFTWARE))
    expect(rows).toEqual([{ id: convocationOf(SOFTWARE), careerId: SOFTWARE, processId: PROCESS, state: "abierto" }])
    expect(log).toEqual([`create:${SOFTWARE}`, `generate:${convocationOf(SOFTWARE)}:${OPENING}`])
    expect(notices.mails).toHaveLength(1)
  })

  it("opens it in a paused process without generating: resuming does that", async () => {
    careers = [SOFTWARE]
    inProgress = { id: PROCESS, state: "pausado" }
    expect(await run((tx) => openCareerInProgressProcess(tx, SOFTWARE))).toBe(convocationOf(SOFTWARE))
    expect(rows.map((row) => row.state)).toEqual(["abierto"])
    expect(log).toEqual([`create:${SOFTWARE}`])
    expect(notices.mails).toEqual([])
  })

  it("does nothing without a process in progress or when the career is already open", async () => {
    inProgress = null
    expect(await run((tx) => openCareerInProgressProcess(tx, SOFTWARE))).toBeNull()
    inProgress = { id: PROCESS, state: "abierto" }
    rows = [{ id: convocationOf(SOFTWARE), careerId: SOFTWARE, processId: PROCESS, state: "abierto" }]
    expect(await run((tx) => openCareerInProgressProcess(tx, SOFTWARE))).toBeNull()
    expect(log).toEqual([])
  })
})
