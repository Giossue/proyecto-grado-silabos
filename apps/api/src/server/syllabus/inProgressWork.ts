import { studyModalityLabel } from "@silabos/shared/schemas/academic"
import { keepChatsOf, type SyllabusEnding } from "../ai/sessionStore"
import { failServerError } from "../http/failures"
import { randomUUID } from "node:crypto"
import { Prisma } from "../../generated/prisma/client"
import { storageWriter } from "../http/storageWriter"
import { epochText, uuidList } from "../../prisma/sql"
import { uuid7 } from "../http/uuid7"
import type { AfterCommit } from "../queue/dispatch"
import { loadSubjectContext } from "../configuration/subjectProfilePreview"
import { isPhpArray, isRecord, phpEquals, phpIdentical, phpJsonDecode, phpShape, record, type PhpRecord } from "../configuration/phpValues"
import { recipientsOn } from "../notifications/queries"
import { notificationDate, storeInternalNotifications, type NotificationScope } from "../notifications/store"
import { assignedManyNotice, assignedNotice, backToDraftNotice, parallelNotice, removedNotice, type ParallelChange } from "../notifications/workflowMessages"
import { dataGet } from "./identificationCard"
import { openCurriculum, WRITER } from "./syllabusSql"
import { CAREER_PATHS, DOCUMENT_PATHS, GenerationRejected, RETURNED_STATES, type GenerateOptions, type WorkScope, type WorkSyllabus } from "./inProgressWorkHelpers"
import { answersTxOn, type AnswersTx } from "./teacherAnswersStore"
import { forgetVersions, keepVersions, keepWorkOnLeaving } from "./syllabusVersionStore"
import type { SyllabusImpact } from "./templateImpact"
import { rowsOf, type Executor } from "./teacherSyllabusQueries"

export const SYLLABUS_ALIVE = Prisma.sql`exists (select 1 from convocatorias_carreras vivo where vivo.convocatoria_carrera_id = silabos.convocatoria_carrera_id
  and exists (select 1 from convocatorias_universidad vivo_proceso where vivo_proceso.convocatoria_universidad_id = vivo.convocatoria_universidad_id))`

type ParallelRow = { id: string; subject_id: string; code: string; shift: string | null; subject: string; modality: string | null; teachers: number; inherited_modality?: boolean; generates?: boolean }

export const CONFIRMATION_FIELD = "confirm_purge"
export const BACK_TO_DRAFT_EVENT = "silabo.devuelto_borrador"
const MALLA_CHANGED = "cambiaron datos de la malla"
const PARALLEL_CHANGED = "cambió el código o la jornada del paralelo"
const SUBJECT_WITHOUT_SYLLABUS = "la materia dejó de generar sílabo"
const SILENT_PATHS = ["subject.position", "curriculum.id", "curriculum.name", "curriculum.cycle_count", "career.code"]
const CURRENT_PATHS = [...DOCUMENT_PATHS, ...SILENT_PATHS, ...CAREER_PATHS, "career.faculty_id", "parallel.id", "parallel.code", "parallel.shift"]
/** Lo que pedían o anunciaban estos avisos deja de ser cierto cuando el sílabo vuelve a borrador. */
const SETTLED_EVENTS = ["silabo.enviado", "silabo.reenviado_coordinacion", "coordinacion.aprobado", "silabo.pendiente_firma"]
/** Abrirlo no cuenta como trabajo, aunque traiga lo del periodo anterior: en cuanto el docente escribe algo pasa a «Borrador». */
export const HAS_WORK = Prisma.sql`silabos.estado_silabo <> 'sin_iniciar'`
/** Lo que se borra al cambiar el docente: un sílabo aprobado se conserva. */
export const LOST_WITH_TEACHER = Prisma.sql`(silabos.estado_silabo <> 'aprobado' and ${HAS_WORK})`
const RETURNABLE = Prisma.sql`silabos.estado_silabo in (${Prisma.join(RETURNED_STATES)})`

type SyllabusChange = { syllabus: WorkSyllabus; context: PhpRecord }
type PendingChange = SyllabusChange & { backToDraft: boolean }

export function idsIn(column: Prisma.Sql, ids: string[]): Prisma.Sql {
  return ids.length === 0 ? Prisma.sql`0 = 1` : Prisma.sql`${column} in (${uuidList(ids)})`
}

export function forSubjects(subjectIds: string[]): Prisma.Sql {
  return Prisma.sql`exists (select 1 from paralelos paralelo_materia where paralelo_materia.paralelo_id = silabos.paralelo_id and ${idsIn(Prisma.sql`paralelo_materia.asignatura_id`, subjectIds)})`
}

export function inProgressFilter(scope: WorkScope = {}): Prisma.Sql {
  const conditions: Prisma.Sql[] = []
  if (scope.subjectIds != null) conditions.push(forSubjects(scope.subjectIds))
  const convocation: Prisma.Sql[] = [
    Prisma.sql`convocatoria_curso.convocatoria_carrera_id = silabos.convocatoria_carrera_id`,
    Prisma.sql`convocatoria_curso.estado_convocatoria_carrera = 'en_curso'`,
    Prisma.sql`exists (select 1 from convocatorias_universidad proceso_curso where proceso_curso.convocatoria_universidad_id = convocatoria_curso.convocatoria_universidad_id
      and proceso_curso.estado_convocatoria_universidad in ('en_curso', 'pausado'))`,
  ]
  if (typeof scope.careerIds === "string") convocation.push(Prisma.sql`convocatoria_curso.carrera_id = ${scope.careerIds}::uuid`)
  if (Array.isArray(scope.careerIds)) convocation.push(idsIn(Prisma.sql`convocatoria_curso.carrera_id`, scope.careerIds))
  conditions.push(Prisma.sql`exists (select 1 from convocatorias_carreras convocatoria_curso where ${Prisma.join(convocation, " and ")})`)
  conditions.push(SYLLABUS_ALIVE)
  return Prisma.join(conditions, " and ")
}

function dataSet(target: PhpRecord, path: string, value: unknown): void {
  const segments = path.split(".")
  let current = target
  for (const segment of segments.slice(0, -1)) {
    if (!isRecord(current[segment])) current[segment] = Array.isArray(current[segment]) ? Object.fromEntries((current[segment] as unknown[]).map((item, index) => [String(index), item])) : {}
    current = current[segment] as PhpRecord
  }
  current[segments[segments.length - 1]] = value
}

function arrHas(target: unknown, path: string): boolean {
  let current = target
  for (const segment of path.split(".")) {
    if (!isPhpArray(current)) return false
    const keyed = Array.isArray(current) ? Object.fromEntries(current.map((item, index) => [String(index), item])) : current
    if (!Object.prototype.hasOwnProperty.call(keyed, segment)) return false
    current = (keyed as PhpRecord)[segment]
  }
  return true
}

function deepCopy(value: PhpRecord): PhpRecord {
  return structuredClone(value)
}

function backToDraftMessage(count: number): string {
  return count === 1
    ? "Este cambio devolverá a borrador 1 sílabo en revisión o aprobado. Conserva su contenido y su historial; el docente deberá enviarlo y firmarlo de nuevo, y recibirá un aviso."
    : `Este cambio devolverá a borrador ${count} sílabos en revisión o aprobados. Conservan su contenido y su historial; cada docente deberá enviarlos y firmarlos de nuevo, y recibirá un aviso.`
}

function confirmationRequired(backToDraft: number): Record<string, string[]> {
  return { purge_required: [backToDraftMessage(backToDraft)], purge_count: [String(backToDraft)] }
}

export const WORK_SYLLABUS_COLUMNS = Prisma.sql`silabos.silabo_id::text as id, silabos.convocatoria_carrera_id::text as convocation_id, silabos.paralelo_id::text as parallel_id,
  silabos.estado_silabo as state, silabos.datos_academicos_silabo::text as context, silabos.iniciado_en is not null as started, silabos.version_borrador as version`

export type WorkSyllabusRow = { id: string; convocation_id: string; parallel_id: string; state: string; context: string; started: boolean; version: number }

export function workSyllabus(row: WorkSyllabusRow): WorkSyllabus {
  return {
    id: row.id,
    convocationId: row.convocation_id,
    parallelId: row.parallel_id,
    state: row.state,
    context: record(phpJsonDecode(row.context)),
    started: row.started,
    version: Number(row.version),
  }
}

type AssignedSyllabus = { id: string; parallel: ParallelRow }

export class InProgressWork {
  private readonly answers: AnswersTx

  constructor(
    readonly executor: Executor,
    readonly afterCommit: AfterCommit,
    readonly notifications?: NotificationScope,
  ) {
    this.answers = answersTxOn(executor)
  }

  private scope(): NotificationScope {
    if (this.notifications === undefined) throw new Error("InProgressWork needs a notification scope.")
    return this.notifications
  }

  private now(): number {
    return this.notifications?.now ?? Math.floor(Date.now() / 1000)
  }

  async syllabi(where: Prisma.Sql, options: { lock?: boolean; ordered?: boolean } = {}): Promise<WorkSyllabus[]> {
    const rows = await rowsOf<WorkSyllabusRow>(
      this.executor,
      Prisma.sql`select ${WORK_SYLLABUS_COLUMNS} from silabos where ${where} ${options.ordered ? Prisma.sql`order by silabos.silabo_id asc` : Prisma.empty} ${options.lock ? Prisma.sql`for update of silabos` : Prisma.empty}`,
    )
    return rows.map(workSyllabus)
  }

  async currentTeachers(syllabusIds: string[]): Promise<Map<string, string[]>> {
    const teachers = new Map<string, string[]>()
    if (syllabusIds.length === 0) return teachers
    const rows = await rowsOf<{ syllabus_id: string; user_id: string }>(
      this.executor,
      Prisma.sql`select distinct docentes.silabo_id::text as syllabus_id, docentes.usuario_id::text as user_id from docentes_vigentes_silabo docentes
        where docentes.silabo_id in (${uuidList(syllabusIds)})`,
    )
    for (const row of rows) teachers.set(row.syllabus_id, [...(teachers.get(row.syllabus_id) ?? []), row.user_id])
    return teachers
  }

  async subjectName(syllabus: WorkSyllabus): Promise<string> {
    const name = dataGet(syllabus.context, "subject.name")
    if (typeof name === "string") return name
    const [row] = await rowsOf<{ name: string }>(
      this.executor,
      Prisma.sql`select asignatura.nombre_asignatura as name from paralelos paralelo inner join asignaturas asignatura on asignatura.asignatura_id = paralelo.asignatura_id
        where paralelo.paralelo_id = ${syllabus.parallelId}::uuid limit 1`,
    )
    if (!row) failServerError()
    return row.name
  }

  private async notifyChanged([title, message]: [string, string], recipientIds: string[], resourceType: string, resourceId: string, periodId: string | null): Promise<void> {
    await storeInternalNotifications(this.scope(), {
      eventType: "silabo.regenerado",
      deduplicationKey: `silabo.regenerado:${resourceId}:${randomUUID()}`,
      recipientIds,
      title,
      message,
      resourceType,
      resourceId,
      periodId,
    })
  }

  private async notifyAssigned(convocationId: string, assigned: AssignedSyllabus[], { periodId, dueAt }: { periodId: string; dueAt: number }): Promise<void> {
    const teachers = await this.currentTeachers(assigned.map(({ id }) => id))
    const received = new Map<string, AssignedSyllabus[]>()
    for (const item of assigned) for (const teacher of teachers.get(item.id) ?? []) received.set(teacher, [...(received.get(teacher) ?? []), item])
    const dueOn = notificationDate(dueAt)
    for (const [teacher, items] of received) {
      const { id, parallel } = items[0]!
      const single = items.length === 1
      const [title, message] = single ? assignedNotice(parallel.subject, parallel.code, dueOn) : assignedManyNotice(items.length, dueOn)
      await storeInternalNotifications(this.scope(), {
        eventType: "silabo.asignado",
        deduplicationKey: `silabo.asignado:${id}`,
        recipientIds: [teacher],
        title,
        message,
        resourceType: single ? "silabo" : "convocatoria",
        resourceId: single ? id : convocationId,
        periodId,
      })
    }
  }

  private async convocationFacts(convocationIds: string[]): Promise<Map<string, { careerId: string; periodId: string }>> {
    const facts = new Map<string, { careerId: string; periodId: string }>()
    if (convocationIds.length === 0) return facts
    const rows = await rowsOf<{ id: string; career_id: string; period_id: string }>(
      this.executor,
      Prisma.sql`select convocatoria.convocatoria_carrera_id::text as id, convocatoria.carrera_id::text as career_id, proceso.periodo_academico_id::text as period_id
        from convocatorias_carreras convocatoria inner join convocatorias_universidad proceso on proceso.convocatoria_universidad_id = convocatoria.convocatoria_universidad_id
        where convocatoria.convocatoria_carrera_id in (${uuidList(convocationIds)})`,
    )
    for (const row of rows) facts.set(row.id, { careerId: row.career_id, periodId: row.period_id })
    return facts
  }

  /** Cuántos sílabos en curso de la materia tienen trabajo y cuántos nadie empezó. */
  async subjectSyllabi(subjectId: string): Promise<{ worked: number; unstarted: number }> {
    const [row] = await rowsOf<{ worked: number; unstarted: number }>(
      this.executor,
      Prisma.sql`select count(*) filter (where ${HAS_WORK})::int as worked, count(*) filter (where not ${HAS_WORK})::int as unstarted from silabos where ${inProgressFilter({ subjectIds: [subjectId] })}`,
    )
    return { worked: Number(row?.worked ?? 0), unstarted: Number(row?.unstarted ?? 0) }
  }

  /** Quita los sílabos que nadie empezó de las materias que ya no generan sílabo. */
  async removeUnstarted(subjectIds: string[]): Promise<number> {
    const syllabi = await this.syllabi(Prisma.sql`${inProgressFilter({ subjectIds })} and not ${HAS_WORK}`, { lock: true })
    if (syllabi.length === 0) return 0
    const ids = syllabi.map((syllabus) => syllabus.id)
    const teachers = await this.currentTeachers(ids)
    const facts = await this.convocationFacts(syllabi.map((syllabus) => syllabus.convocationId))
    const groups = new Map<string, { teacher: string; career: string; period: string | null; subjects: string[] }>()
    for (const syllabus of syllabi) {
      const fact = facts.get(syllabus.convocationId)
      const subject = await this.subjectName(syllabus)
      for (const teacher of teachers.get(syllabus.id) ?? []) {
        const [career, period] = [fact?.careerId ?? "", fact?.periodId ?? null]
        const key = `${teacher}|${career}|${period ?? ""}`
        const group = groups.get(key) ?? { teacher, career, period, subjects: [] }
        group.subjects.push(subject)
        groups.set(key, group)
      }
    }
    await this.deleteAggregates(ids, { state: "eliminado", reason: SUBJECT_WITHOUT_SYLLABUS })
    for (const { teacher, career, period, subjects } of groups.values()) {
      await this.notifyChanged(removedNotice([...new Set(subjects)], subjects.length, SUBJECT_WITHOUT_SYLLABUS), [teacher], "carrera", career, period)
    }
    return ids.length
  }

  /** Guarda lo que escribió quien deja un paralelo con el sílabo en curso y le avisa; se llama antes de quitar la asignación. */
  async notifyTeacherLeaving(assignmentId: string): Promise<void> {
    const [left] = await rowsOf<{ parallel_id: string; user_id: string }>(
      this.executor,
      Prisma.sql`select asignacion.paralelo_id::text as parallel_id, rol.usuario_id::text as user_id from asignaciones_paralelo asignacion
        inner join asignaciones_rol rol on rol.asignacion_rol_id = asignacion.asignacion_rol_id
        where asignacion.asignacion_paralelo_id = ${assignmentId}::uuid and asignacion.asignacion_paralelo_activa = true limit 1`,
    )
    if (!left) return
    await keepWorkOnLeaving(this.executor, Prisma.sql`asignacion.asignacion_paralelo_id = ${assignmentId}::uuid`, this.now())
    await this.notifyParallel(await this.ofParallel(left.parallel_id), [left.user_id], "sin_docente")
  }

  /** Le avisa a quien vuelve a un paralelo que sigue con el sílabo que ya tenía. */
  async notifyTeacherReturned(parallelId: string, userId: string): Promise<void> {
    await this.notifyParallel(await this.ofParallel(parallelId), [userId], "regresa")
  }

  private ofParallel(parallelId: string, options: { lock?: boolean } = {}): Promise<WorkSyllabus[]> {
    return this.syllabi(Prisma.sql`${inProgressFilter()} and silabos.paralelo_id = ${parallelId}::uuid`, options)
  }

  private async notifyParallel(syllabi: WorkSyllabus[], recipients: string[], change: ParallelChange): Promise<void> {
    if (recipients.length === 0) return
    for (const syllabus of syllabi) {
      const parallel = await this.parallelById(syllabus.parallelId)
      if (parallel === null) continue
      const { careerId, periodId } = await this.convocationPeriod(syllabus.convocationId)
      await this.notifyChanged(parallelNotice(parallel.subject, parallel.code, change), recipients, "carrera", careerId, periodId)
    }
  }

  async writerOf(parallelId: string): Promise<string | null> {
    const [row] = await rowsOf<{ id: string | null }>(
      this.executor,
      Prisma.sql`select ${WRITER}::text as id from silabos where ${inProgressFilter()} and silabos.paralelo_id = ${parallelId}::uuid limit 1`,
    )
    return row?.id ?? null
  }

  /** Lo escrito en los sílabos en curso de esos paralelos queda a nombre de su autor, antes de que algo lo cambie. */
  async keepWorkOf(parallelIds: string[]): Promise<void> {
    for (const parallelId of parallelIds) await keepVersions(this.executor, (await this.ofParallel(parallelId)).map((syllabus) => syllabus.id), "cambio_docente", this.now())
  }

  /**
   * El docente nuevo empieza de cero. Un sílabo aprobado no se toca: sigue valiendo para el paralelo.
   * `writer` es quien escribió el sílabo, leído antes de asignar al nuevo: un guardado del mismo segundo no puede pasar a su nombre.
   */
  async restartForParallel(parallelId: string, previousTeacher: string | null = null, writer: string | null = null): Promise<number> {
    const syllabi = await this.ofParallel(parallelId, { lock: true })
    const approved = syllabi.filter((syllabus) => syllabus.state === "aprobado")
    const restarted = syllabi.filter((syllabus) => syllabus.state !== "aprobado")
    await keepVersions(this.executor, syllabi.map((syllabus) => syllabus.id), "cambio_docente", this.now(), writer)
    if (restarted.length > 0) await this.deleteAggregates(restarted.map((syllabus) => syllabus.id), { state: "reiniciado", reason: "cambió el docente del paralelo" }, true)
    for (const syllabus of restarted) {
      const parallel = await this.parallelById(syllabus.parallelId)
      if (parallel?.generates === false) continue
      const id = await this.generateForParallel(syllabus.convocationId, syllabus.parallelId)
      if (parallel !== null) await this.notifyAssigned(syllabus.convocationId, [{ id, parallel }], await this.convocationPeriod(syllabus.convocationId))
    }
    for (const syllabus of approved) await this.notifyParallel([syllabus], (await this.currentTeachers([syllabus.id])).get(syllabus.id) ?? [], "recibe_aprobado")
    if (previousTeacher !== null) {
      await this.notifyParallel(restarted, [previousTeacher], "otro_docente")
      await this.notifyParallel(approved, [previousTeacher], "otro_docente_aprobado")
    }
    return restarted.length
  }

  /** Los datos vigentes de la malla, la carrera y el paralelo, sobre lo que el sílabo ya tenía guardado. */
  private async currentContext(syllabus: WorkSyllabus): Promise<PhpRecord> {
    const { periodId } = await this.convocationPeriod(syllabus.convocationId)
    const built = await this.contextOf(syllabus.parallelId, periodId)
    if (built === null) failServerError()
    const context = deepCopy(syllabus.context)
    for (const path of CURRENT_PATHS) dataSet(context, path, dataGet(built.context, path))
    return context
  }

  private async returnToDraft(where: Prisma.Sql, reason: string): Promise<number> {
    const syllabi = await this.syllabi(Prisma.sql`${inProgressFilter()} and ${RETURNABLE} and ${where}`, { lock: true })
    const changes: SyllabusChange[] = []
    for (const syllabus of syllabi) changes.push({ syllabus, context: await this.currentContext(syllabus) })
    await this.sendBackToDraft(changes, reason)
    return syllabi.length
  }

  /** Un sílabo aprobado que Coordinación le devuelve al docente. */
  returnSyllabusToDraft(syllabusId: string): Promise<number> {
    return this.returnToDraft(Prisma.sql`silabos.silabo_id = ${syllabusId}::uuid`, "Coordinación lo devolvió")
  }

  /** El código y la jornada del paralelo salen en el documento: lo enviado o aprobado se vuelve a enviar, y el resto solo toma los datos nuevos. */
  async applyParallelChange(parallelId: string): Promise<void> {
    await this.returnToDraft(Prisma.sql`silabos.paralelo_id = ${parallelId}::uuid`, PARALLEL_CHANGED)
    for (const syllabus of await this.ofParallel(parallelId, { lock: true })) await this.saveContext(syllabus, await this.currentContext(syllabus))
  }

  private async saveContext(syllabus: WorkSyllabus, context: PhpRecord): Promise<void> {
    if (phpIdentical(context, syllabus.context)) return
    await this.executor.$executeRaw(Prisma.sql`update silabos set datos_academicos_silabo = ${JSON.stringify(phpShape(context))}::jsonb where silabo_id = ${syllabus.id}::uuid`)
    syllabus.context = context
  }

  /** Los que pierden trabajo si cambia su docente. */
  async parallelsWithStartedSyllabus(parallelIds: string[]): Promise<string[]> {
    if (parallelIds.length === 0) return []
    const rows = await rowsOf<{ id: string }>(
      this.executor,
      Prisma.sql`select silabos.paralelo_id::text as id from silabos where ${inProgressFilter()} and ${idsIn(Prisma.sql`silabos.paralelo_id`, parallelIds)}
        and ${LOST_WITH_TEACHER}`,
    )
    return [...new Set(rows.map((row) => row.id))]
  }

  async parallelsWithSentSyllabus(parallelIds: string[]): Promise<string[]> {
    if (parallelIds.length === 0) return []
    const rows = await rowsOf<{ id: string }>(
      this.executor,
      Prisma.sql`select silabos.paralelo_id::text as id from silabos where ${inProgressFilter()} and ${idsIn(Prisma.sql`silabos.paralelo_id`, parallelIds)}
        and ${RETURNABLE}`,
    )
    return [...new Set(rows.map((row) => row.id))]
  }

  async parallelHasSentSyllabus(parallelId: string): Promise<boolean> {
    return (await this.parallelsWithSentSyllabus([parallelId])).length > 0
  }

  async applyTemplateImpact(syllabus: WorkSyllabus, impact: SyllabusImpact): Promise<void> {
    if (!impact.affected && !impact.moved) return
    if (impact.lost || impact.corrected.length > 0) await keepVersions(this.executor, [syllabus.id], "cambio_plantilla", this.now())
    await this.answers.saveAnswers(syllabus.id, impact.answers)
    await this.executor.$executeRaw(Prisma.sql`update silabos set estado_silabo = ${impact.backToDraft ? "borrador" : syllabus.state}, version_borrador = ${syllabus.version + 1}
      where silabo_id = ${syllabus.id}::uuid`)
    if (impact.backToDraft) await this.forgetSettledNotices([syllabus.id])
  }

  async sync(confirmed: boolean, careerId: string | string[], subjectIds: string[] | null = null): Promise<number> {
    const syllabi = await this.syllabi(inProgressFilter({ careerIds: careerId, subjectIds }), { lock: true })
    const pending = await this.pendingChanges(syllabi)
    const returning = pending.filter((item) => item.backToDraft).length
    if (returning > 0 && !confirmed) throw new GenerationRejected(confirmationRequired(returning))
    await this.applyChanges(pending)
    return returning
  }

  async returningToDraft(syllabi: WorkSyllabus[]): Promise<string[]> {
    const pending = await this.pendingChanges(syllabi, true)
    return pending.filter((item) => item.backToDraft).map((item) => item.syllabus.id)
  }

  async catchUp(careerIds: string[]): Promise<void> {
    const syllabi = await this.syllabi(inProgressFilter({ careerIds }), { lock: true, ordered: true })
    await this.applyChanges(await this.pendingChanges(syllabi, true))
  }

  private async parallelById(parallelId: string): Promise<ParallelRow | null> {
    const [parallel] = await rowsOf<ParallelRow>(
      this.executor,
      Prisma.sql`select paralelo.paralelo_id::text as id, paralelo.asignatura_id::text as subject_id, paralelo.codigo_paralelo as code, paralelo.jornada_paralelo as shift,
          asignatura.nombre_asignatura as subject,
          coalesce(asignatura.modalidad_asignatura::text, malla.modalidad_malla::text) as modality, asignatura.modalidad_asignatura is null as inherited_modality, 0 as teachers,
          (asignatura.asignatura_activa and asignatura.genera_silabo_asignatura) as generates
        from paralelos paralelo
          inner join asignaturas asignatura on asignatura.asignatura_id = paralelo.asignatura_id
          inner join mallas malla on malla.malla_id = asignatura.malla_id
        where paralelo.paralelo_id = ${parallelId}::uuid limit 1`,
    )
    return parallel ?? null
  }

  async contextOf(parallelId: string, periodId: string): Promise<{ parallel: ParallelRow; context: PhpRecord } | null> {
    const parallel = await this.parallelById(parallelId)
    if (parallel === null) return null
    return { parallel, context: await this.academicContext(parallel, periodId) }
  }

  private async pendingChanges(syllabi: WorkSyllabus[], onlyStoredPaths = false): Promise<PendingChange[]> {
    const pending: PendingChange[] = []
    const facts = await this.convocationFacts([...new Set(syllabi.map((syllabus) => syllabus.convocationId))])
    for (const syllabus of syllabi) {
      const fact = facts.get(syllabus.convocationId)
      if (fact === undefined) failServerError()
      const built = await this.contextOf(syllabus.parallelId, fact.periodId)
      if (built === null) continue
      const { parallel, context } = built
      const updated = deepCopy(syllabus.context)
      const career = dataGet(updated, "career")
      if (!(isRecord(career) && Object.prototype.hasOwnProperty.call(career, "faculty_logo"))) dataSet(updated, "career.faculty_logo", dataGet(context, "career.faculty_logo"))
      let visible = false
      let silent = false
      const sent = RETURNED_STATES.includes(syllabus.state)
      const keptWhileSent = (path: string) => sent && parallel.inherited_modality === true && path === "scheduled_subject.modality"
      for (const path of [...DOCUMENT_PATHS.filter((candidate) => !keptWhileSent(candidate)), ...SILENT_PATHS, ...(sent ? [] : CAREER_PATHS)]) {
        const value = dataGet(context, path)
        if (!phpEquals(dataGet(updated, path), value)) {
          if (DOCUMENT_PATHS.includes(path) && (!onlyStoredPaths || arrHas(updated, path))) visible = true
          else silent = true
          dataSet(updated, path, value)
        }
      }
      if (!visible && !silent) continue
      if (sent && visible) {
        for (const path of [...CAREER_PATHS, "scheduled_subject.modality"]) dataSet(updated, path, dataGet(context, path))
      }
      pending.push({ syllabus, context: updated, backToDraft: visible && sent })
    }
    return pending
  }

  private async applyChanges(pending: PendingChange[]): Promise<void> {
    for (const { syllabus, context } of pending.filter((item) => !item.backToDraft)) await this.saveContext(syllabus, context)
    await this.sendBackToDraft(pending.filter((item) => item.backToDraft), MALLA_CHANGED)
  }

  /** Conservan sus respuestas y todo su historial: envíos, firmas, comentarios y PDF. `guardado_en` no cambia: dice cuándo escribió el docente. */
  private async sendBackToDraft(changes: SyllabusChange[], reason: string): Promise<void> {
    if (changes.length === 0) return
    const recipients = recipientsOn(this.executor)
    const returned = new Map<string, SyllabusChange[]>()
    for (const change of changes) {
      const { syllabus, context } = change
      await this.executor.$executeRaw(Prisma.sql`update silabos set datos_academicos_silabo = ${JSON.stringify(phpShape(context))}::jsonb, estado_silabo = 'borrador',
        version_borrador = ${syllabus.version + 1} where silabo_id = ${syllabus.id}::uuid`)
      for (const teacher of await recipients.teachersFor(syllabus.id)) returned.set(teacher, [...(returned.get(teacher) ?? []), change])
    }
    await this.forgetSettledNotices(changes.map(({ syllabus }) => syllabus.id))
    await this.notifyBackToDraft(returned, reason)
  }

  private async forgetSettledNotices(syllabusIds: string[]): Promise<void> {
    await this.executor.$executeRaw(Prisma.sql`SET LOCAL app.reinicio_institucional = 'on'`)
    await this.executor.$executeRaw(Prisma.sql`delete from notificaciones where (recurso_id in (${uuidList(syllabusIds)}) and tipo_notificacion in (${Prisma.join(SETTLED_EVENTS)}))
      or recurso_id in (select exportacion.exportacion_silabo_id from exportaciones_silabo exportacion
        inner join revisiones_silabo revision on revision.revision_silabo_id = exportacion.revision_silabo_id where revision.silabo_id in (${uuidList(syllabusIds)}))`)
    await this.executor.$executeRaw(Prisma.sql`SET LOCAL app.reinicio_institucional = 'off'`)
  }

  private async notifyBackToDraft(returned: Map<string, SyllabusChange[]>, reason: string): Promise<void> {
    const facts = await this.convocationFacts([...new Set([...returned.values()].flat().map(({ syllabus }) => syllabus.convocationId))])
    for (const [teacher, changes] of returned) {
      const careers = Map.groupBy(changes, ({ syllabus }) => `${facts.get(syllabus.convocationId)?.careerId ?? ""}|${facts.get(syllabus.convocationId)?.periodId ?? ""}`)
      for (const [key, group] of careers) {
        const [careerId, periodId] = key.split("|")
        const subjects: string[] = []
        for (const { syllabus, context } of group) subjects.push(await this.subjectName({ ...syllabus, context }))
        const [title, message] = backToDraftNotice([...new Set(subjects)], group.length, reason)
        const only = group.length === 1 ? group[0]!.syllabus.id : null
        await storeInternalNotifications(this.scope(), {
          eventType: BACK_TO_DRAFT_EVENT,
          deduplicationKey: `${BACK_TO_DRAFT_EVENT}:${only ?? careerId}:${teacher}:${randomUUID()}`,
          recipientIds: [teacher],
          title,
          message,
          resourceType: only === null ? "carrera" : "silabo",
          resourceId: only ?? careerId!,
          periodId: periodId || null,
        })
      }
    }
  }

  async clearHistory(syllabusIds: string[]): Promise<string[]> {
    const executor = this.executor
    await executor.$executeRaw(Prisma.sql`SET LOCAL app.reinicio_institucional = 'on'`)
    if (syllabusIds.length === 0) return []
    const revisionIds = (
      await rowsOf<{ id: string }>(executor, Prisma.sql`select revision_silabo_id::text as id from revisiones_silabo where silabo_id in (${uuidList(syllabusIds)})`)
    ).map((row) => row.id)
    const exports =
      revisionIds.length === 0
        ? []
        : await rowsOf<{ object_id: string | null }>(
            executor,
            Prisma.sql`select archivo_pdf_id::text as object_id from exportaciones_silabo where revision_silabo_id in (${uuidList(revisionIds)})`,
          )
    const objectIds = [...new Set(exports.map((row) => row.object_id).filter((id): id is string => id !== null && id !== ""))]
    const objects =
      objectIds.length === 0
        ? []
        : await rowsOf<{ disk: string; path: string }>(executor, Prisma.sql`select disco as disk, ruta_archivo as path from archivos where archivo_id in (${uuidList(objectIds)})`)
    await executor.$executeRaw(Prisma.sql`delete from firmas_silabo where silabo_id in (${uuidList(syllabusIds)})`)
    if (revisionIds.length > 0) {
      await executor.$executeRaw(Prisma.sql`delete from notificaciones where recurso_id in (select exportacion_silabo_id from exportaciones_silabo where revision_silabo_id in (${uuidList(revisionIds)}))`)
      await executor.$executeRaw(Prisma.sql`delete from exportaciones_silabo where revision_silabo_id in (${uuidList(revisionIds)})`)
    }
    if (objectIds.length > 0) await executor.$executeRaw(Prisma.sql`delete from archivos where archivo_id in (${uuidList(objectIds)})`)
    this.afterCommit(async () => {
      for (const object of objects) {
        try {
          await storageWriter().delete(object.disk, object.path)
        } catch {}
      }
    })
    if (revisionIds.length === 0) return []
    await executor.$executeRaw(Prisma.sql`delete from envios_biblioteca where revision_silabo_id in (${uuidList(revisionIds)})`)
    await executor.$executeRaw(Prisma.sql`delete from aprobaciones_silabo where revision_silabo_id in (${uuidList(revisionIds)})`)
    const ordered = await rowsOf<{ id: string }>(
      executor,
      Prisma.sql`select revision_silabo_id::text as id from revisiones_silabo where revision_silabo_id in (${uuidList(revisionIds)}) order by numero_revision desc`,
    )
    for (const row of ordered) await executor.$executeRaw(Prisma.sql`delete from revisiones_silabo where revision_silabo_id = ${row.id}::uuid`)
    return revisionIds
  }

  async deleteAggregates(syllabusIds: string[], ending: SyllabusEnding, teacherChanged = false): Promise<void> {
    const revisionIds = await this.clearHistory(syllabusIds)
    const resources = [...syllabusIds, ...revisionIds]
    if (resources.length > 0) await this.executor.$executeRaw(Prisma.sql`delete from notificaciones where recurso_id in (${uuidList(resources)})`)
    if (syllabusIds.length === 0) return
    await forgetVersions(this.executor, syllabusIds, teacherChanged)
    await keepChatsOf(this.executor, Prisma.sql`silabos.silabo_id in (${uuidList(syllabusIds)})`, ending)
    await this.executor.$executeRaw(Prisma.sql`delete from silabos where silabo_id in (${uuidList(syllabusIds)}) and ${SYLLABUS_ALIVE}`)
  }

  private async parallelRows(where: Prisma.Sql, careerId: string, lock: boolean): Promise<ParallelRow[]> {
    return rowsOf<ParallelRow>(
      this.executor,
      Prisma.sql`select paralelo.paralelo_id::text as id, paralelo.asignatura_id::text as subject_id, paralelo.codigo_paralelo as code, paralelo.jornada_paralelo as shift,
          asignatura.nombre_asignatura as subject,
          coalesce(asignatura.modalidad_asignatura::text, malla.modalidad_malla::text) as modality, asignatura.modalidad_asignatura is null as inherited_modality,
          (select count(*)::int from asignaciones_paralelo asignacion where asignacion.paralelo_id = paralelo.paralelo_id and asignacion.asignacion_paralelo_activa = true
            and exists (select 1 from asignaciones_rol rol where rol.asignacion_rol_id = asignacion.asignacion_rol_id and rol.asignacion_rol_activa = true
              and rol.rol = 'docente' and rol.carrera_id = ${careerId}::uuid
              and exists (select 1 from usuarios usuario where usuario.usuario_id = rol.usuario_id and usuario.usuario_activo = true))) as teachers
        from paralelos paralelo
          inner join asignaturas asignatura on asignatura.asignatura_id = paralelo.asignatura_id
          inner join mallas malla on malla.malla_id = asignatura.malla_id
        where ${where}
        order by paralelo.asignatura_id asc, paralelo.codigo_paralelo asc ${lock ? Prisma.sql`for update of paralelo` : Prisma.empty}`,
    )
  }

  async academicContext(parallel: ParallelRow, periodId: string): Promise<PhpRecord> {
    const subject = await loadSubjectContext(this.executor, parallel.subject_id)
    const [period] = await rowsOf<{ code: string }>(
      this.executor,
      Prisma.sql`select codigo_periodo_academico as code from periodos_academicos where periodo_academico_id = ${periodId}::uuid limit 1`,
    )
    if (subject === null || !period || parallel.modality === null) failServerError()
    return {
      ...subject,
      parallel: { id: parallel.id, code: parallel.code, shift: parallel.shift },
      scheduled_subject: { period: period.code, modality: studyModalityLabel(parallel.modality) },
    }
  }

  private async convocationPeriod(convocationId: string): Promise<{ careerId: string; periodId: string; dueAt: number }> {
    const [row] = await rowsOf<{ career_id: string; period_id: string; due_at: string }>(
      this.executor,
      Prisma.sql`select convocatoria.carrera_id::text as career_id, proceso.periodo_academico_id::text as period_id, ${epochText(Prisma.raw("proceso.fecha_entrega"))} as due_at
        from convocatorias_carreras convocatoria inner join convocatorias_universidad proceso on proceso.convocatoria_universidad_id = convocatoria.convocatoria_universidad_id
        where convocatoria.convocatoria_carrera_id = ${convocationId}::uuid limit 1`,
    )
    if (!row) failServerError()
    return { careerId: row.career_id, periodId: row.period_id, dueAt: Number(row.due_at) }
  }

  private async generate(convocationId: string, periodId: string, parallel: ParallelRow): Promise<string> {
    const context = await this.academicContext(parallel, periodId)
    const id = uuid7()
    await this.executor.$executeRaw(Prisma.sql`insert into silabos (silabo_id, convocatoria_carrera_id, paralelo_id, datos_academicos_silabo, estado_silabo)
      values (${id}::uuid, ${convocationId}::uuid, ${parallel.id}::uuid, ${JSON.stringify(phpShape(context))}::jsonb, 'sin_iniciar')`)
    return id
  }

  async generateForParallel(convocationId: string, parallelId: string): Promise<string> {
    const { careerId, periodId } = await this.convocationPeriod(convocationId)
    const [parallel] = await this.parallelRows(Prisma.sql`paralelo.paralelo_id = ${parallelId}::uuid`, careerId, false)
    if (!parallel) failServerError()
    return this.generate(convocationId, periodId, parallel)
  }

  async generateConvocation(convocationId: string, options: GenerateOptions = {}): Promise<number> {
    const { careerId, periodId, dueAt } = await this.convocationPeriod(convocationId)
    const filters = [
      Prisma.sql`asignatura.carrera_id = ${careerId}::uuid`,
      Prisma.sql`asignatura.asignatura_activa = true`,
      Prisma.sql`asignatura.genera_silabo_asignatura = true`,
      openCurriculum("asignatura"),
    ]
    if (options.subjectId != null) filters.push(Prisma.sql`paralelo.asignatura_id = ${options.subjectId}::uuid`)
    if (options.subjectIds != null) filters.push(options.subjectIds.length === 0 ? Prisma.sql`false` : Prisma.sql`paralelo.asignatura_id in (${uuidList(options.subjectIds)})`)
    if (options.parallelId != null) filters.push(Prisma.sql`paralelo.paralelo_id = ${options.parallelId}::uuid`)
    const parallels = await this.parallelRows(Prisma.join(filters, " and "), careerId, true)
    if (parallels.length > 0) {
      await this.executor.$queryRaw(Prisma.sql`select asignacion_paralelo_id from asignaciones_paralelo where paralelo_id in (${uuidList(parallels.map((row) => row.id))})
        and asignacion_paralelo_activa = true for update`)
    }
    if (parallels.length === 0 && options.allowEmpty) return 0
    if (parallels.length === 0) throw new GenerationRejected({ convocation: ["No existen paralelos de la carrera."] })
    const covered = new Set(
      (
        await rowsOf<{ id: string }>(
          this.executor,
          Prisma.sql`select silabos.paralelo_id::text as id from silabos where silabos.convocatoria_carrera_id = ${convocationId}::uuid and ${SYLLABUS_ALIVE}`,
        )
      ).map((row) => row.id),
    )
    const groups = new Map<string, ParallelRow[]>()
    for (const parallel of parallels) groups.set(parallel.subject_id, [...(groups.get(parallel.subject_id) ?? []), parallel])
    for (const group of groups.values()) {
      const pending = group.filter((parallel) => !covered.has(parallel.id))
      if (!options.skipIncomplete && pending.some((parallel) => Number(parallel.teachers) !== 1)) {
        throw new GenerationRejected({ convocation: [`La materia ${group[0].subject} debe tener exactamente un docente vigente por paralelo.`] })
      }
    }
    const created: AssignedSyllabus[] = []
    for (const parallel of parallels) {
      if (covered.has(parallel.id) || (options.skipIncomplete && Number(parallel.teachers) !== 1)) continue
      created.push({ id: await this.generate(convocationId, periodId, parallel), parallel })
    }
    if (options.notifyTeacher) await this.notifyAssigned(convocationId, created, { periodId, dueAt })
    return created.length
  }
}
