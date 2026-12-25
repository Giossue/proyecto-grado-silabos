import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import type { PrismaService } from "../../prisma/prisma.service"
import { phpJsonDecode } from "../configuration/phpValues"
import { canonicalJson } from "../documents/canonicalJson"
import { PDF_CACHE_DISK, previewPeriodFolder } from "../documents/pdfCache"
import { storageWriter } from "../http/storageWriter"
import { buildSyllabusSnapshot } from "../documents/syllabusSnapshot"
import { snapshotSourceOn } from "../documents/syllabusSnapshotStore"
import { institutionToday, systemNow } from "../shared/clock"
import { type WriteOptions } from "../notifications/queries"
import { CLOSED_DOCUMENT, finalizeEndedProcesses, type ClosingDeps, type ClosingTx } from "./processClosing"
import { lockProcessState, processRepositoryOn, processTx } from "./processQueries"
import { withAfterCommit } from "../queue/afterCommit"
import { dbTransaction, type TransactionRunner } from "./reviewDecisionStore"
import { careerLabelSql, WRITER } from "./syllabusSql"
import { rowsOf } from "./teacherSyllabusQueries"

const PROCESS_ALIVE = Prisma.sql`exists (select 1 from convocatorias_universidad proceso where proceso.convocatoria_universidad_id = convocatorias_carreras.convocatoria_universidad_id)`

function closingTx(executor: Db): ClosingTx {
  return {
    lockProcess: (id) => lockProcessState(executor, id),
    async closeProcess(id, keepPausedAt) {
      await executor.$executeRaw`update convocatorias_universidad set estado_convocatoria_universidad = ${"cerrado"},
        ${keepPausedAt ? Prisma.empty : Prisma.sql`pausado_en = null,`} finalizada_en = clock_timestamp()
        where convocatorias_universidad.convocatoria_universidad_id = ${id}::uuid`
    },
    async lockOpenSyllabi(processId) {
      // Quien guarda un Word espera a que terminen las copias: así ve cuáles lo usan y no lo borra.
      await executor.$queryRaw(Prisma.sql`select plantilla_id from plantilla_silabo for share`)
      await executor.$queryRaw(Prisma.sql`select convocatoria_carrera_id::text as id from convocatorias_carreras
        where convocatoria_universidad_id = ${processId}::uuid order by convocatoria_carrera_id asc for update`)
      const rows = await rowsOf<{ id: string; context: string | null }>(
        executor,
        Prisma.sql`select silabos.silabo_id::text as id, silabos.datos_academicos_silabo::text as context from silabos
          where exists (select 1 from convocatorias_carreras where convocatorias_carreras.convocatoria_carrera_id = silabos.convocatoria_carrera_id
              and convocatorias_carreras.convocatoria_universidad_id = ${processId}::uuid and ${PROCESS_ALIVE})
            and silabos.estado_silabo not in ('en_revision', 'aprobado')
            and exists (select 1 from convocatorias_carreras where convocatorias_carreras.convocatoria_carrera_id = silabos.convocatoria_carrera_id and ${PROCESS_ALIVE})
          for update of silabos`,
      )
      return rows.map((row) => ({ id: row.id, context: phpJsonDecode(row.context) }))
    },
    snapshot: (syllabusId) => buildSyllabusSnapshot(syllabusId, snapshotSourceOn(executor)),
    async storeClosedDocument(syllabusId, snapshot) {
      await executor.$executeRaw(Prisma.sql`update silabos set datos_academicos_silabo = (case jsonb_typeof(datos_academicos_silabo)
          when 'object' then datos_academicos_silabo
          when 'array' then (select coalesce(jsonb_object_agg((item.position - 1)::text, item.value), '{}'::jsonb)
            from jsonb_array_elements(datos_academicos_silabo) with ordinality as item(value, position))
          else '{}'::jsonb end) || jsonb_build_object(${CLOSED_DOCUMENT}::text, ${canonicalJson(snapshot)}::jsonb)
        where silabo_id = ${syllabusId}::uuid`)
    },
    async keepClosingFacts(processId) {
      await executor.$executeRaw(Prisma.sql`update silabos set
          docente_cierre_id = coalesce(
            case when silabos.estado_silabo in ('en_revision', 'aprobado') then (select revision.enviado_por from revisiones_silabo revision
              where revision.silabo_id = silabos.silabo_id order by revision.numero_revision desc limit 1) end,
            (select docente.usuario_id from docentes_vigentes_silabo docente where docente.silabo_id = silabos.silabo_id limit 1),
            case when silabos.iniciado_en is not null then ${WRITER} end),
          datos_academicos_silabo = (case jsonb_typeof(silabos.datos_academicos_silabo) when 'object' then silabos.datos_academicos_silabo else '{}'::jsonb end)
            || jsonb_build_object('closing', jsonb_build_object('career', ${careerLabelSql("carrera")}, 'faculty', facultad.nombre_facultad))
        from convocatorias_carreras convocatoria inner join carreras carrera on carrera.carrera_id = convocatoria.carrera_id
          left join facultades facultad on facultad.facultad_id = carrera.facultad_id
        where convocatoria.convocatoria_carrera_id = silabos.convocatoria_carrera_id and convocatoria.convocatoria_universidad_id = ${processId}::uuid
          and convocatoria.estado_convocatoria_carrera <> 'cerrado'`)
    },
    async periodCode(processId) {
      const [row] = await rowsOf<{ code: string }>(
        executor,
        Prisma.sql`select periodo.codigo_periodo_academico as code from convocatorias_universidad proceso
          inner join periodos_academicos periodo on periodo.periodo_academico_id = proceso.periodo_academico_id
          where proceso.convocatoria_universidad_id = ${processId}::uuid`,
      )
      return row?.code ?? null
    },
    async closeConvocations(processId) {
      await executor.$executeRaw`update convocatorias_carreras set estado_convocatoria_carrera = ${"cerrado"},
        estado_previo_cierre_convocatoria_carrera = convocatorias_carreras.estado_convocatoria_carrera
        where (convocatorias_carreras.convocatoria_universidad_id = ${processId}::uuid
          and convocatorias_carreras.estado_convocatoria_carrera = ${"en_curso"} and ${PROCESS_ALIVE})`
    },
  }
}

export function closingDepsOn(executor: Db, transaction: TransactionRunner, options: WriteOptions = {}): Omit<ClosingDeps, "bridge"> {
  const now = options.now ?? systemNow
  return {
    processes: processRepositoryOn(executor, (work) => withAfterCommit((afterCommit) => transaction((inner) => work(processTx(inner, afterCommit, now()))))),
    now,
    transaction: (work) => transaction((inner) => work(closingTx(inner))),
    removePreviews: (period) => storageWriter().deleteDirectory(PDF_CACHE_DISK, previewPeriodFolder(period)),
  }
}

export function createClosingDeps(prisma: PrismaService): Omit<ClosingDeps, "bridge"> {
  return closingDepsOn(prisma, dbTransaction(prisma))
}

export async function endedProcessesOn(executor: Db, today: string): Promise<string[]> {
  const rows = await rowsOf<{ id: string }>(
    executor,
    Prisma.sql`select proceso.convocatoria_universidad_id::text as id from convocatorias_universidad proceso
      inner join periodos_academicos periodo on periodo.periodo_academico_id = proceso.periodo_academico_id
      where proceso.estado_convocatoria_universidad in ('en_curso', 'pausado') and periodo.fecha_fin_periodo < ${today}::date`,
  )
  return rows.map((row) => row.id)
}

export function finalizeEndedProcessesOn(prisma: PrismaService, today: () => string = institutionToday): Promise<number> {
  return finalizeEndedProcesses(() => endedProcessesOn(prisma, today()), createClosingDeps(prisma))
}
