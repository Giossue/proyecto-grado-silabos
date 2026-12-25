import { Prisma } from "../../generated/prisma/client"
import { uuidList } from "../../prisma/sql"
import { phpEquals, phpShape, type PhpRecord } from "../configuration/phpValues"
import { recipientsOn } from "../notifications/queries"
import { storeInternalNotifications } from "../notifications/store"
import { returnedFromReviewNotice, TEMPLATE_REDONE, templateChangedNotice, type TemplateChangedItem } from "../notifications/workflowMessages"
import { writableForm } from "../configuration/formTemplate"
import { Missing } from "../http/failures"
import { MODELS } from "../http/models"
import { decidedHandovers, returnApprovals } from "./coordinationHandover"
import { InProgressWork, SYLLABUS_ALIVE } from "./inProgressWork"
import { SENT_STATES, type WorkSyllabus } from "./inProgressWorkHelpers"
import { answersTxOn } from "./teacherAnswersStore"
import { convocationsIn, currentWordDocument, impactsOf, impactSummary, impactSyllabi, systemDataOn, type DraftImpact, type SyllabusImpact } from "./templateImpact"
import { rowsOf, type Executor } from "./teacherSyllabusQueries"

export const CLOSED_DOCUMENT = "closed_document"
const RESTARTED_WHEN_PARALLEL_CHANGES = ["en_revision", "aprobado"]
const STAFF_EVENT = "proceso.reanudado"

export type ReopenPlan = {
  period: boolean
  subjects: string[]
  teachers: string[]
  parallels: string[]
  handovers: string[]
  counts: { to_draft: number; restarted: number; to_coordination: number }
}

export type TemplateChange = { changedAt: string; key: string }

export type TemplateAdaptation = { syllabus: WorkSyllabus; careerId: string; impact: SyllabusImpact }

export type TemplatePlan = { summary: DraftImpact; changes: TemplateAdaptation[] }

type ReviewQueue = "coordinacion" | "biblioteca"

type PlannedSyllabus = WorkSyllabus & {
  careerId: string
  periodCode: string | null
  parallelCode: string | null
  parallelShift: string | null
  subjectId: string
  generates: boolean
  closingTeacherId: string | null
}

type ActiveAssignment = { parallelId: string; assignedAfterClose: boolean; userId: string }

function dataGetOr(target: PhpRecord, path: string, fallback: unknown): unknown {
  let value: unknown = target
  for (const segment of path.split(".")) {
    if (!isKeyed(value) || !Object.prototype.hasOwnProperty.call(value, segment)) return fallback
    value = (value as Record<string, unknown>)[segment]
  }
  return value
}

function isKeyed(value: unknown): boolean {
  return typeof value === "object" && value !== null
}

function differs(stored: PhpRecord, path: string, current: unknown): boolean {
  return !phpEquals(dataGetOr(stored, path, current), current)
}

function unique(values: string[]): string[] {
  return [...new Set(values)]
}

export async function templateChangedSince(executor: Executor, reference: "pausado_en" | "reopen", processId: string): Promise<TemplateChange | null> {
  const moment =
    reference === "pausado_en"
      ? Prisma.sql`(select pausado_en from convocatorias_universidad where convocatoria_universidad_id = ${processId}::uuid)`
      : Prisma.sql`(select coalesce(pausado_en, finalizada_en) from convocatorias_universidad where convocatoria_universidad_id = ${processId}::uuid)`
  const [row] = await rowsOf<{ changed_at: string | null; key: string | null }>(
    executor,
    Prisma.sql`select plantilla.plantilla_modificada_en::text as changed_at,
        to_char(plantilla.plantilla_modificada_en at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as key
      from (select plantilla_modificada_en from plantilla_silabo limit 1) plantilla
      where ${moment} is not null and plantilla.plantilla_modificada_en > ${moment}`,
  )
  return row && row.changed_at !== null && row.key !== null ? { changedAt: row.changed_at, key: row.key } : null
}

async function lockOpenConvocations(executor: Executor, processId: string): Promise<string[]> {
  const rows = await rowsOf<{ id: string }>(
    executor,
    Prisma.sql`select convocatoria_carrera_id::text as id from convocatorias_carreras where convocatoria_universidad_id = ${processId}::uuid
      and estado_convocatoria_carrera = 'en_curso'
      and exists (select 1 from convocatorias_universidad proceso where proceso.convocatoria_universidad_id = convocatorias_carreras.convocatoria_universidad_id)
      order by convocatoria_carrera_id asc for update`,
  )
  return rows.map((row) => row.id)
}

export async function planTemplateChange(work: InProgressWork, processId: string, convocationIds: string[] | null): Promise<TemplatePlan> {
  const executor = work.executor
  const stored = await answersTxOn(executor).templateForm()
  if (stored === null) throw new Missing(MODELS.template)
  const form = writableForm(stored)
  const ids = convocationIds ?? (await lockOpenConvocations(executor, processId))
  const rows = ids.length === 0 ? [] : await impactSyllabi(executor, convocationsIn(ids), true)
  const answers = new Map(rows.map((row) => [row.id, row.answers]))
  const word = rows.length === 0 ? null : await currentWordDocument(executor)
  const found = await impactsOf(form, rows, { storedAnswers: async (id) => answers.get(id) ?? {}, systemData: systemDataOn(executor) }, word)
  return {
    summary: impactSummary(found.map(({ syllabus, impact }) => ({ career: syllabus.career, impact }))),
    changes: found.map(({ syllabus, impact }) => ({ syllabus, careerId: syllabus.careerId, impact })),
  }
}

async function reviewQueues(executor: Executor, syllabusIds: string[]): Promise<Map<string, ReviewQueue>> {
  const queues = new Map<string, ReviewQueue>()
  if (syllabusIds.length === 0) return queues
  const rows = await rowsOf<{ id: string; approved: boolean; verified: boolean }>(
    executor,
    Prisma.sql`select revision.silabo_id::text as id,
        exists (select 1 from aprobaciones_silabo where aprobaciones_silabo.revision_silabo_id = revision.revision_silabo_id) as approved,
        exists (select 1 from envios_biblioteca envio where envio.revision_silabo_id = revision.revision_silabo_id and envio.verificado_en is not null) as verified
      from revisiones_silabo revision
      where revision.silabo_id in (${uuidList(syllabusIds)})
        and revision.numero_revision = (select max(ultima.numero_revision) from revisiones_silabo ultima where ultima.silabo_id = revision.silabo_id)`,
  )
  for (const row of rows) {
    if (!row.approved) queues.set(row.id, "coordinacion")
    else if (!row.verified) queues.set(row.id, "biblioteca")
  }
  return queues
}

const added = <T>(groups: Map<string, T[]>, key: string, items: T[]): void => void groups.set(key, [...(groups.get(key) ?? []), ...items])

export async function adaptProcessToTemplate(work: InProgressWork, processId: string, plan: TemplatePlan, change: TemplateChange): Promise<void> {
  const affected = plan.changes.filter(({ impact }) => impact.affected)
  if (affected.length === 0) return
  const scope = work.notifications
  if (scope === undefined) throw new Error("InProgressWork needs a notification scope.")
  const executor = work.executor
  const recipients = recipientsOn(executor)
  const queues = await reviewQueues(
    executor,
    affected.filter(({ syllabus, impact }) => impact.backToDraft && syllabus.state === "en_revision").map(({ syllabus }) => syllabus.id),
  )
  const teachers = new Map<string, TemplateChangedItem[]>()
  const coordination = new Map<string, string[]>()
  const library: string[] = []
  for (const { syllabus, careerId, impact } of affected) {
    const subject = await work.subjectName(syllabus)
    for (const teacher of await recipients.teachersFor(syllabus.id)) added(teachers, teacher, [{ subject, returned: impact.backToDraft, lost: impact.lost }])
    const queue = queues.get(syllabus.id)
    if (queue === "coordinacion") added(coordination, careerId, [subject])
    if (queue === "biblioteca") library.push(subject)
    await work.applyTemplateImpact(syllabus, impact)
  }
  for (const [teacher, items] of teachers) {
    const [title, message] = templateChangedNotice(items)
    await storeInternalNotifications(scope, {
      eventType: TEMPLATE_REDONE,
      deduplicationKey: `${TEMPLATE_REDONE}:${processId}:${change.key}`,
      recipientIds: [teacher],
      title,
      message,
      resourceType: "proceso_silabos",
      resourceId: processId,
    })
  }
  const staff = new Map<string, string[]>()
  for (const [careerId, subjects] of coordination) for (const person of await recipients.coordinatorsForCareer(careerId)) added(staff, person, subjects)
  if (library.length > 0) for (const person of await recipients.librarians()) added(staff, person, library)
  for (const [person, subjects] of staff) {
    const [title, message] = returnedFromReviewNotice(subjects)
    await storeInternalNotifications(scope, {
      eventType: STAFF_EVENT,
      deduplicationKey: `${STAFF_EVENT}:${processId}:${change.key}:${person}`,
      recipientIds: [person],
      title,
      message,
      resourceType: "proceso_silabos",
      resourceId: processId,
    })
  }
}

export async function convocationsToReopen(executor: Executor, processId: string): Promise<string[]> {
  const rows = await rowsOf<{ id: string }>(
    executor,
    Prisma.sql`select convocatoria_carrera_id::text as id from convocatorias_carreras where convocatoria_universidad_id = ${processId}::uuid
      and estado_convocatoria_carrera = 'cerrado' and estado_previo_cierre_convocatoria_carrera is not null
      and exists (select 1 from convocatorias_universidad proceso where proceso.convocatoria_universidad_id = convocatorias_carreras.convocatoria_universidad_id)
      order by convocatoria_carrera_id asc for update`,
  )
  return rows.map((row) => row.id)
}

export async function reopenProcess(work: InProgressWork, processId: string): Promise<string[]> {
  const executor = work.executor
  const convocations = await rowsOf<{ id: string; previous: string }>(
    executor,
    Prisma.sql`select convocatoria_carrera_id::text as id, estado_previo_cierre_convocatoria_carrera as previous from convocatorias_carreras
      where convocatoria_universidad_id = ${processId}::uuid and estado_convocatoria_carrera = 'cerrado' and estado_previo_cierre_convocatoria_carrera is not null
      and exists (select 1 from convocatorias_universidad proceso where proceso.convocatoria_universidad_id = convocatorias_carreras.convocatoria_universidad_id)
      order by convocatoria_carrera_id asc for update`,
  )
  const ids = convocations.map((row) => row.id)
  const syllabi = ids.length === 0 ? [] : await work.syllabi(Prisma.sql`silabos.convocatoria_carrera_id in (${uuidList(ids)}) and ${SYLLABUS_ALIVE}`, { lock: true, ordered: true })
  for (const syllabus of syllabi) {
    if (Object.prototype.hasOwnProperty.call(syllabus.context, CLOSED_DOCUMENT)) {
      const context = Object.fromEntries(Object.entries(syllabus.context).filter(([key]) => key !== CLOSED_DOCUMENT))
      await executor.$executeRaw(Prisma.sql`update silabos set datos_academicos_silabo = ${JSON.stringify(phpShape(context))}::jsonb where silabo_id = ${syllabus.id}::uuid`)
    }
  }
  if (ids.length > 0) {
    await executor.$executeRaw(Prisma.sql`update silabos set docente_cierre_id = null, datos_academicos_silabo = datos_academicos_silabo - 'closing'
      where convocatoria_carrera_id in (${uuidList(ids)}) and jsonb_typeof(datos_academicos_silabo) = 'object'`)
  }
  const reopened = convocations.filter((row) => row.previous === "en_curso").map((row) => row.id)
  if (ids.length > 0) {
    await executor.$executeRaw(Prisma.sql`update convocatorias_carreras set estado_convocatoria_carrera = estado_previo_cierre_convocatoria_carrera, estado_previo_cierre_convocatoria_carrera = null
      where convocatoria_carrera_id in (${uuidList(ids)})
        and exists (select 1 from convocatorias_universidad proceso where proceso.convocatoria_universidad_id = convocatorias_carreras.convocatoria_universidad_id)`)
  }
  await executor.$executeRaw(Prisma.sql`update convocatorias_universidad set estado_convocatoria_universidad = 'en_curso', finalizada_en = null, pausado_en = null
    where convocatoria_universidad_id = ${processId}::uuid`)
  return reopened
}

export class ReopenCatchUp {
  readonly executor: Executor

  constructor(
    readonly work: InProgressWork,
    readonly afterCommit: (callback: () => unknown) => void,
  ) {
    this.executor = work.executor
  }

  private async planned(convocationIds: string[]): Promise<PlannedSyllabus[]> {
    if (convocationIds.length === 0) return []
    const syllabi = await this.work.syllabi(Prisma.sql`silabos.convocatoria_carrera_id in (${uuidList(convocationIds)}) and ${SYLLABUS_ALIVE}`, { lock: true, ordered: true })
    const planned: PlannedSyllabus[] = []
    for (const syllabus of syllabi) {
      const [row] = await rowsOf<{
        career_id: string
        period_code: string | null
        parallel_code: string | null
        parallel_shift: string | null
        subject_id: string
        generates: boolean
        closing_teacher_id: string | null
      }>(
        this.executor,
        Prisma.sql`select convocatoria.carrera_id::text as career_id, periodo.codigo_periodo_academico as period_code,
            paralelo.codigo_paralelo as parallel_code, paralelo.jornada_paralelo as parallel_shift, paralelo.asignatura_id::text as subject_id,
            (asignatura.asignatura_activa and asignatura.genera_silabo_asignatura) as generates,
            (select silabos.docente_cierre_id::text from silabos where silabos.silabo_id = ${syllabus.id}::uuid) as closing_teacher_id
          from convocatorias_carreras convocatoria
            inner join convocatorias_universidad proceso on proceso.convocatoria_universidad_id = convocatoria.convocatoria_universidad_id
            inner join periodos_academicos periodo on periodo.periodo_academico_id = proceso.periodo_academico_id
            cross join paralelos paralelo inner join asignaturas asignatura on asignatura.asignatura_id = paralelo.asignatura_id
          where convocatoria.convocatoria_carrera_id = ${syllabus.convocationId}::uuid and paralelo.paralelo_id = ${syllabus.parallelId}::uuid limit 1`,
      )
      if (!row) throw new Error("syllabus without parallel or period")
      planned.push({
        ...syllabus,
        careerId: row.career_id,
        periodCode: row.period_code,
        parallelCode: row.parallel_code,
        parallelShift: row.parallel_shift,
        subjectId: row.subject_id,
        generates: row.generates,
        closingTeacherId: row.closing_teacher_id,
      })
    }
    return planned
  }

  private async assignments(parallelIds: string[], processId: string): Promise<Map<string, ActiveAssignment>> {
    const found = new Map<string, ActiveAssignment>()
    if (parallelIds.length === 0) return found
    const rows = await rowsOf<{ parallel_id: string; after_close: boolean | null; user_id: string }>(
      this.executor,
      Prisma.sql`select asignacion.paralelo_id::text as parallel_id,
          asignacion.asignado_en >= date_trunc('second', (select finalizada_en from convocatorias_universidad where convocatoria_universidad_id = ${processId}::uuid)) as after_close,
          rol.usuario_id::text as user_id
        from asignaciones_paralelo asignacion
          inner join asignaciones_rol rol on rol.asignacion_rol_id = asignacion.asignacion_rol_id
        where asignacion.paralelo_id in (${uuidList(parallelIds)}) and asignacion.asignacion_paralelo_activa = true`,
    )
    for (const row of rows) found.set(row.parallel_id, { parallelId: row.parallel_id, assignedAfterClose: row.after_close === true, userId: row.user_id })
    return found
  }

  private async teacherChanged(syllabus: PlannedSyllabus, assignment: ActiveAssignment | undefined, finalized: boolean): Promise<boolean> {
    if (assignment === undefined || !finalized || !assignment.assignedAfterClose) return false
    if (SENT_STATES.includes(syllabus.state)) {
      const [revision] = await rowsOf<{ author: string | null }>(
        this.executor,
        Prisma.sql`select enviado_por::text as author from revisiones_silabo where silabo_id = ${syllabus.id}::uuid
          and exists (select 1 from silabos where silabos.silabo_id = revisiones_silabo.silabo_id and ${SYLLABUS_ALIVE}) order by numero_revision desc limit 1`,
      )
      const author = revision?.author ?? null
      return author !== null && author !== assignment.userId
    }
    return (syllabus.state === "borrador" || (syllabus.state === "sin_iniciar" && syllabus.started)) && syllabus.closingTeacherId !== assignment.userId
  }

  private async handovers(syllabi: PlannedSyllabus[], processId: string, finalized: boolean): Promise<string[]> {
    if (!finalized) return []
    const careers = unique(syllabi.map((syllabus) => syllabus.careerId))
    if (careers.length === 0) return []
    const rows = await rowsOf<{ id: string }>(
      this.executor,
      Prisma.sql`select carrera_id::text as id from asignaciones_rol where rol = 'coordinador'
        and carrera_id in (${uuidList(careers)})
        and asignado_en >= date_trunc('second', (select finalizada_en from convocatorias_universidad where convocatoria_universidad_id = ${processId}::uuid))`,
    )
    return unique(rows.map((row) => row.id))
  }

  async plan(convocationIds: string[], processId: string, finalized: boolean): Promise<ReopenPlan> {
    const syllabi = await this.planned(convocationIds)
    const assignments = await this.assignments(
      syllabi.map((syllabus) => syllabus.parallelId),
      processId,
    )
    const period = syllabi.some((syllabus) => differs(syllabus.context, "scheduled_subject.period", syllabus.periodCode))
    const subjects = syllabi.filter((syllabus) => !syllabus.generates)
    const teachers: PlannedSyllabus[] = []
    for (const syllabus of syllabi) if (await this.teacherChanged(syllabus, assignments.get(syllabus.parallelId), finalized)) teachers.push(syllabus)
    const parallels = syllabi.filter(
      (syllabus) => differs(syllabus.context, "parallel.code", syllabus.parallelCode) || differs(syllabus.context, "parallel.shift", syllabus.parallelShift),
    )
    const restarted = period
      ? syllabi
      : [...subjects, ...teachers, ...parallels.filter((syllabus) => RESTARTED_WHEN_PARALLEL_CHANGES.includes(syllabus.state))].filter(
          (syllabus, index, all) => all.findIndex((other) => other.id === syllabus.id) === index,
        )
    const restartedIds = new Set(restarted.map((syllabus) => syllabus.id))
    const remaining = syllabi.filter((syllabus) => !restartedIds.has(syllabus.id))
    const toDraft = await this.work.returningToDraft(remaining)
    const handovers = await this.handovers(syllabi, processId, finalized)
    const toCoordination = remaining.filter((syllabus) => !toDraft.includes(syllabus.id)).filter((syllabus) => handovers.includes(syllabus.careerId))
    return {
      period,
      subjects: unique(subjects.map((syllabus) => syllabus.subjectId)),
      teachers: unique(teachers.map((syllabus) => syllabus.parallelId)),
      parallels: unique(parallels.map((syllabus) => syllabus.parallelId)),
      handovers,
      counts: {
        to_draft: toDraft.length,
        restarted: restarted.filter((syllabus) => syllabus.state !== "sin_iniciar" || syllabus.started).length,
        to_coordination: (await decidedHandovers(this.executor, toCoordination)).length,
      },
    }
  }

  async apply(plan: ReopenPlan, convocationIds: string[], periodId: string): Promise<void> {
    if (plan.period) await this.work.regenerate({ periodId }, "cambió el periodo académico", true)
    if (plan.subjects.length > 0) await this.work.regenerate({ subjectIds: plan.subjects }, "la materia dejó de generar sílabo", true)
    for (const parallelId of plan.teachers) await this.work.restartForParallel(parallelId)
    for (const parallelId of plan.parallels) await this.work.restartSentForParallel(parallelId)
    const careers =
      convocationIds.length === 0
        ? []
        : (
            await rowsOf<{ id: string }>(
              this.executor,
              Prisma.sql`select carrera_id::text as id from convocatorias_carreras where convocatoria_carrera_id in (${uuidList(convocationIds)})
                and exists (select 1 from convocatorias_universidad proceso where proceso.convocatoria_universidad_id = convocatorias_carreras.convocatoria_universidad_id)`,
            )
          ).map((row) => row.id)
    await this.work.catchUp(careers)
    for (const parallelId of plan.parallels) await this.work.refreshParallel(parallelId)
    for (const careerId of plan.handovers) await returnApprovals(this.executor, this.afterCommit, careerId, (where) => this.work.syllabi(where, { lock: true }))
  }
}
