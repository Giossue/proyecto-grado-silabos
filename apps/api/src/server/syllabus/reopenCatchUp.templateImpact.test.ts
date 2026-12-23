// @vitest-environment node
import { describe, expect, it } from "vitest"
import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import { fakeNotificationTransaction, notificationWorld, recipient } from "../notifications/testing"
import { InProgressWork } from "./inProgressWork"
import { adaptProcessToTemplate, planTemplateChange } from "./reopenCatchUp"

const PROCESS = "0195e7a0-0000-7000-8000-000000000301"
const CONVOCATION = "0195e7a0-0000-7000-8000-000000000302"
const CAREER = "0195e7a0-0000-7000-8000-000000000303"
const [DRAFT, APPROVED, AT_COORDINATION, AT_LIBRARY] = ["01", "02", "03", "04"].map((end) => `0195e7a0-0000-7000-8000-0000000003${end}`)
const [TEACHER_ONE, TEACHER_TWO, TEACHER_THREE, COORDINATOR, LIBRARIAN] = ["a1", "a2", "a3", "c1", "b1"].map((end) => `0195e7a0-0000-7000-8000-0000000004${end}`)
const NOW = 1_800_000_000
const CHANGE = { changedAt: "2026-12-12 10:00:00+00", key: "2026-12-12T10:00:00.000000Z" }

const question = (clave: string, rest: Record<string, unknown> = {}) => ({ clave, nombre: clave, tipo: "corta", obligatoria: true, ...rest })
const FORM = { secciones: [{ clave: "datos", titulo: "Datos", preguntas: [question("tema"), question("nivel")] }] }
const NEXT = { secciones: [{ clave: "datos", titulo: "Datos", preguntas: [question("nivel")] }] }

type Word = { id: string; sha256: string }
type Row = { id: string; state: string; subject: string; answers: Record<string, unknown>; teacher: string; sent?: { form: unknown; word: Word } }
const ROWS: Row[] = [
  { id: DRAFT, state: "borrador", subject: "Redes", answers: { tema: "Redes", nivel: "1" }, teacher: TEACHER_ONE },
  { id: APPROVED, state: "aprobado", subject: "Bases", answers: { nivel: "2" }, teacher: TEACHER_TWO },
  { id: AT_COORDINATION, state: "en_revision", subject: "Cálculo", answers: { tema: "Límites", nivel: "3" }, teacher: TEACHER_THREE },
  { id: AT_LIBRARY, state: "en_revision", subject: "Física", answers: { tema: "Ondas", nivel: "4" }, teacher: TEACHER_THREE },
]

type Statement = { text: string; values: unknown[] }

function recordingDb(form: unknown, rows: Row[] = ROWS, word: Word | null = null) {
  const statements: Statement[] = []
  const run = (kind: "query" | "execute") => async (query: TemplateStringsArray | Prisma.Sql, ...given: unknown[]) => {
    const sql = query instanceof Prisma.Sql ? query : Prisma.sql(query, ...given)
    const text = sql.text.replace(/\s+/g, " ").trim()
    statements.push({ text: `${kind}: ${text}`, values: sql.values })
    if (kind === "execute") return 1
    if (text.includes("definicion_plantilla::text")) return [{ id: PROCESS, modifiedAt: null, definition: "{}", form: JSON.stringify(form) }]
    if (text.includes("paralelos.codigo_paralelo as code")) return [{ context: JSON.stringify({ subject: { hours_pae: sql.values.includes(APPROVED) ? "0.00" : "48.00" } }), code: "A", shift: null }]
    if (text.startsWith("select formulario_plantilla")) return form === null ? [] : [{ form: JSON.stringify(form) }]
    if (text.includes("from convocatorias_carreras where convocatoria_universidad_id")) return [{ id: CONVOCATION }]
    if (text.includes("from plantilla_silabo inner join archivos")) return word === null ? [] : [word]
    if (text.includes("silabos.respuestas_silabo::text as answers")) {
      return rows.map((row) => ({
        id: row.id,
        convocation_id: CONVOCATION,
        parallel_id: row.id,
        state: row.state,
        context: JSON.stringify({ subject: { name: row.subject } }),
        started: true,
        version: 5,
        answers: JSON.stringify(row.answers),
        career_id: CAREER,
        career: "Software",
        sent_form: row.sent === undefined ? null : JSON.stringify(row.sent.form),
        sent_word_id: row.sent?.word.id ?? null,
        sent_word_sha: row.sent?.word.sha256 ?? null,
      }))
    }
    if (text.includes("from revisiones_silabo revision")) {
      return [
        { id: AT_COORDINATION, approved: false, verified: false },
        { id: AT_LIBRARY, approved: true, verified: false },
      ]
    }
    if (text.includes("from docentes_vigentes_silabo")) return rows.filter((row) => row.id === sql.values[0]).map((row) => ({ id: row.teacher }))
    if (text.includes("rol = 'coordinador'")) return [{ id: COORDINATOR }]
    if (sql.values.includes("bibliotecario")) return [{ id: LIBRARIAN }]
    return []
  }
  return { db: { $queryRaw: run("query"), $executeRaw: run("execute") } as unknown as Db, statements }
}

const people = [TEACHER_ONE, TEACHER_TWO, TEACHER_THREE, COORDINATOR, LIBRARIAN].map((id) => recipient(id))

async function applied(form: unknown = NEXT, rows: Row[] = ROWS, word: Word | null = null) {
  const { db, statements } = recordingDb(form, rows, word)
  const world = notificationWorld({ users: people, emailEvents: ["proceso.reanudado"] })
  const plan = await fakeNotificationTransaction(world, NOW, async (scope) => {
    const work = new InProgressWork(db, scope.afterCommit, scope)
    const planned = await planTemplateChange(work, PROCESS, null)
    await adaptProcessToTemplate(work, PROCESS, planned, CHANGE)
    return planned
  })
  return { plan, statements, world }
}

const writes = (statements: Statement[]) => statements.filter(({ text }) => text.startsWith("execute:"))

describe("aplicar un cambio del formulario al reanudar o al reabrir", () => {
  it("un formulario guardado que no pasa la validación detiene todo sin tocar respuestas", async () => {
    const { db, statements } = recordingDb({ secciones: "rota" })
    const work = new InProgressWork(db, () => {})

    await expect(planTemplateChange(work, PROCESS, null)).rejects.toThrow("El formulario guardado de la plantilla no pasa la validación")
    expect(writes(statements)).toEqual([])
  })

  it("sin plantilla no aplica nada", async () => {
    const { db, statements } = recordingDb(null)

    await expect(planTemplateChange(new InProgressWork(db, () => {}), PROCESS, null)).rejects.toMatchObject({ response: expect.objectContaining({ status: 404 }) })
    expect(writes(statements)).toEqual([])
  })

  it("una pregunta nueva que depende de las horas de la malla solo devuelve los enviados a los que les toca", async () => {
    const byHours = question("practicas", { condiciones: { union: "o", reglas: [{ dato: "horas_practicas", prueba: "mayor", valor: "0" }] } })
    const { db, statements } = recordingDb({ secciones: [{ clave: "datos", titulo: "Datos", preguntas: [question("tema", { obligatoria: false }), question("nivel"), byHours] }] })
    const plan = await planTemplateChange(new InProgressWork(db, () => {}), PROCESS, null)

    expect(plan.changes.filter(({ impact }) => impact.backToDraft).map(({ syllabus }) => syllabus.id)).toEqual([AT_COORDINATION, AT_LIBRARY])
    expect(statements.filter(({ text }) => text.includes("paralelos.codigo_paralelo as code")).map(({ values }) => values[0])).toEqual([APPROVED, AT_COORDINATION, AT_LIBRARY])
  })

  it("resume cuántos sílabos siguen igual, pierden respuestas o vuelven a borrador", async () => {
    const { plan } = await applied()

    expect(plan.summary).toEqual({ affected: true, counted: true, in_progress: 4, keep: 1, lose: 3, back_to_draft: 2, careers: [{ name: "Software", in_progress: 4, keep: 1, lose: 3, back_to_draft: 2 }] })
  })

  it("cambia solo los afectados, conserva el historial y no recrea ninguno", async () => {
    const { statements } = await applied()
    const saved = writes(statements).filter(({ text }) => text.includes("set respuestas_silabo"))
    const states = writes(statements).filter(({ text }) => text.includes("set estado_silabo"))

    expect(saved.map(({ values }) => [values[1], JSON.parse(values[0] as string)])).toEqual([
      [DRAFT, { nivel: "1" }],
      [AT_COORDINATION, { nivel: "3" }],
      [AT_LIBRARY, { nivel: "4" }],
    ])
    expect(states.map(({ values }) => [values[3], values[0], values[1]])).toEqual([
      [DRAFT, "borrador", 6],
      [AT_COORDINATION, "borrador", 6],
      [AT_LIBRARY, "borrador", 6],
    ])
    expect(writes(statements).filter(({ text }) => /delete|insert into silabos|SET LOCAL/.test(text))).toEqual([])
  })

  it("avisa solo a los docentes de los sílabos que cambiaron, con lo que les pasó", async () => {
    const { world } = await applied()

    expect(world.notifications.map(({ userId, type, title, message, resourceType, resourceId }) => ({ userId, type, title, message, resourceType, resourceId }))).toEqual([
      {
        userId: TEACHER_ONE,
        type: "proceso.plantilla_rehecho",
        title: "Su sílabo cambió",
        message: "Cambió la plantilla: el sílabo de Redes perdió las respuestas que el formulario nuevo ya no acepta. Revíselo.",
        resourceType: "proceso_silabos",
        resourceId: PROCESS,
      },
      {
        userId: TEACHER_THREE,
        type: "proceso.plantilla_rehecho",
        title: "Sus sílabos cambiaron",
        message: "Cambió la plantilla. Los sílabos de Cálculo y Física perdieron las respuestas que el formulario nuevo ya no acepta. Los sílabos de Cálculo y Física volvieron a borrador, con su historial. Revíselos y vuelva a enviarlos.",
        resourceType: "proceso_silabos",
        resourceId: PROCESS,
      },
    ])
  })

  it("avisa a Coordinación y a Biblioteca de los sílabos que esperaban su revisión", async () => {
    const { world } = await applied()

    expect(world.mails.map(({ to, data }) => ({ to, title: (data as { title: string }).title, body: (data as { body: string }).body }))).toEqual([
      {
        to: recipient(COORDINATOR).email,
        title: "Un sílabo volvió a borrador",
        body: "El sílabo de Cálculo, que esperaba su revisión, volvió a borrador porque cambió la plantilla. Le llegará de nuevo cuando el docente lo envíe.",
      },
      {
        to: recipient(LIBRARIAN).email,
        title: "Un sílabo volvió a borrador",
        body: "El sílabo de Física, que esperaba su revisión, volvió a borrador porque cambió la plantilla. Le llegará de nuevo cuando el docente lo envíe.",
      },
    ])
  })

  it("un cambio que no afecta a nadie no escribe ni avisa", async () => {
    const { plan, statements, world } = await applied({ secciones: [{ clave: "datos", titulo: "Datos", preguntas: [question("nivel", { nombre: "Nivel del curso" }), question("tema", { obligatoria: false })] }] })

    expect(plan.summary).toMatchObject({ affected: false })
    expect(writes(statements)).toEqual([])
    expect(world.notifications).toEqual([])
    expect(world.mails).toEqual([])
  })

  it("devuelve a borrador a los enviados y aprobados cuyo Word o formulario de envío no es el actual, sin tocar los borradores", async () => {
    const word = { id: "0195e7a0-0000-7000-8000-000000000501", sha256: "a".repeat(64) }
    const oldWord = { id: "0195e7a0-0000-7000-8000-000000000500", sha256: "b".repeat(64) }
    const renamed = { secciones: [{ clave: "datos", titulo: "Datos", preguntas: [question("tema", { nombre: "Tema central" }), question("nivel")] }] }
    const rows: Row[] = [
      { id: DRAFT, state: "borrador", subject: "Redes", answers: { tema: "Redes", nivel: "1" }, teacher: TEACHER_ONE, sent: { form: renamed, word: oldWord } },
      { id: APPROVED, state: "aprobado", subject: "Bases", answers: { tema: "Datos", nivel: "2" }, teacher: TEACHER_TWO, sent: { form: FORM, word: oldWord } },
      { id: AT_COORDINATION, state: "en_revision", subject: "Cálculo", answers: { tema: "Límites", nivel: "3" }, teacher: TEACHER_THREE, sent: { form: FORM, word } },
      { id: AT_LIBRARY, state: "en_revision", subject: "Física", answers: { tema: "Ondas", nivel: "4" }, teacher: TEACHER_THREE, sent: { form: renamed, word } },
    ]
    const { plan, statements, world } = await applied(FORM, rows, word)
    const states = writes(statements).filter(({ text }) => text.includes("set estado_silabo"))
    const saved = writes(statements).filter(({ text }) => text.includes("set respuestas_silabo"))

    expect(plan.summary).toMatchObject({ affected: true, in_progress: 4, keep: 2, lose: 0, back_to_draft: 2 })
    expect(states.map(({ values }) => [values[3], values[0]])).toEqual([
      [APPROVED, "borrador"],
      [AT_LIBRARY, "borrador"],
    ])
    expect(saved.map(({ values }) => [values[1], JSON.parse(values[0] as string)])).toEqual([
      [APPROVED, { tema: "Datos", nivel: "2" }],
      [AT_LIBRARY, { tema: "Ondas", nivel: "4" }],
    ])
    expect(world.notifications.map(({ userId, type, message }) => ({ userId, type, message }))).toEqual([
      { userId: TEACHER_TWO, type: "proceso.plantilla_rehecho", message: expect.stringContaining("volvió a borrador") },
      { userId: TEACHER_THREE, type: "proceso.plantilla_rehecho", message: expect.stringContaining("volvió a borrador") },
    ])
    expect(world.mails.map(({ to, data }) => ({ to, body: (data as { body: string }).body }))).toEqual([{ to: recipient(LIBRARIAN).email, body: expect.stringContaining("El sílabo de Física") }])
  })
})
