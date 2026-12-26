import { lockedDecisionBlock } from "./reviewDecisionStore"
import { Prisma } from "../../generated/prisma/client"
import { inTransaction } from "../../prisma/db"
import type { PrismaService } from "../../prisma/prisma.service"
import { fromEpoch, institutionDateSql, jsonText, uuidList } from "../../prisma/sql"
import { phpJsonDecode } from "../configuration/phpValues"
import type { DraftFieldStore, DraftFieldTx, DraftSyllabus } from "./draftField"
import type { IdentificationSource } from "./identificationCard"
import { authoredBySql, currentTeacherSql, SYLLABUS_EXISTS } from "./syllabusSql"
import { CAMPUS_FIELD, COREQUISITES_FIELD, documentText, FORMATION_FIELD } from "./teacherFields"
import { answeredDocuments, answersTxOn } from "./teacherAnswersStore"
import { keepProgress, keepVersions } from "./syllabusVersionStore"
import { rowsOf, type Executor } from "./teacherSyllabusQueries"

const factsOf = (userId: string): Prisma.Sql => Prisma.sql`select silabos.silabo_id as id, silabos.estado_silabo as state, convocatorias_carreras.carrera_id as "careerId",
        convocatorias_carreras.estado_convocatoria_carrera as "convocationState", convocatorias_universidad.estado_convocatoria_universidad as "processState",
        ${institutionDateSql(Prisma.raw("convocatorias_universidad.fecha_entrega"))} as "dueOn",
        ${currentTeacherSql(userId)} as "currentTeacher", ${authoredBySql(userId)} as "writtenByUser",
        exists (select envios_biblioteca.envio_biblioteca_id from envios_biblioteca
          inner join revisiones_silabo on revisiones_silabo.revision_silabo_id = envios_biblioteca.revision_silabo_id
          where revisiones_silabo.silabo_id = silabos.silabo_id) as "hasLibrarySubmission",
        paralelos.asignatura_id as "subjectId", silabos.iniciado_en is not null as started
      from silabos
        inner join convocatorias_carreras on convocatorias_carreras.convocatoria_carrera_id = silabos.convocatoria_carrera_id
        inner join convocatorias_universidad on convocatorias_universidad.convocatoria_universidad_id = convocatorias_carreras.convocatoria_universidad_id
        inner join paralelos on paralelos.paralelo_id = silabos.paralelo_id`

export async function syllabusFacts(executor: Executor, id: string, userId: string): Promise<DraftSyllabus | null> {
  const [row] = await rowsOf<DraftSyllabus>(executor, Prisma.sql`${factsOf(userId)} where silabos.silabo_id = ${id}::uuid limit 1`)
  return row ?? null
}

export async function manySyllabusFacts(executor: Executor, ids: string[], userId: string): Promise<DraftSyllabus[]> {
  return ids.length === 0 ? [] : rowsOf<DraftSyllabus>(executor, Prisma.sql`${factsOf(userId)} where silabos.silabo_id in (${uuidList(ids)})`)
}

export async function identificationSource(executor: Executor, syllabusId: string): Promise<IdentificationSource> {
  const [syllabus] = await rowsOf<{ context: string | null; code: string | null; shift: string | null }>(
    executor,
    Prisma.sql`select ${jsonText(Prisma.raw("silabos.datos_academicos_silabo"))} as context, paralelos.codigo_paralelo as code, paralelos.jornada_paralelo as shift
      from silabos left join paralelos on paralelos.paralelo_id = silabos.paralelo_id
      where silabos.silabo_id = ${syllabusId}::uuid limit 1`,
  )
  const teachers = await rowsOf<{ name: string; email: string }>(
    executor,
    Prisma.sql`select usuarios.nombre_usuario as name, usuarios.correo_electronico as email
      from usuarios inner join docentes_vigentes_silabo on usuarios.usuario_id = docentes_vigentes_silabo.usuario_id
      where docentes_vigentes_silabo.silabo_id = ${syllabusId}::uuid`,
  )
  const documents = await answeredDocuments(answersTxOn(executor), syllabusId)
  const written = (key: string) => (documents.has(key) ? documentText(documents.get(key)) : null)
  return {
    context: phpJsonDecode(syllabus?.context ?? "[]"),
    parallelCode: syllabus?.code ?? null,
    parallelShift: syllabus?.shift ?? null,
    teachers,
    formation: written(FORMATION_FIELD),
    campus: written(CAMPUS_FIELD),
    corequisites: written(COREQUISITES_FIELD),
  }
}

function draftTx(executor: Executor): DraftFieldTx {
  return {
    ...answersTxOn(executor),
    processBlock: (id) => lockedDecisionBlock(executor, id),
    async lockSyllabus(id) {
      const [row] = await rowsOf<{ id: string; state: string; version: number; subjectId: string; started: boolean }>(
        executor,
        Prisma.sql`select silabos.silabo_id as id, silabos.estado_silabo as state, silabos.version_borrador as version, silabos.iniciado_en is not null as started,
            (select paralelos.asignatura_id from paralelos where paralelos.paralelo_id = silabos.paralelo_id) as "subjectId"
          from silabos where silabos.silabo_id = ${id}::uuid and ${SYLLABUS_EXISTS} limit 1 for update`,
      )
      return row ? { id: row.id, state: row.state, version: Number(row.version), subjectId: row.subjectId, started: row.started === true } : null
    },
    keepProgress: (syllabusId, now, person, erasing) => (erasing ? keepVersions(executor, [syllabusId], "respuesta_borrada", now, person) : keepProgress(executor, syllabusId, now, person)),
    async saveDraft(syllabusId, version, savedAt, state) {
      await executor.$executeRaw`update silabos set estado_silabo = ${state}, version_borrador = ${version}, guardado_en = ${fromEpoch(savedAt)} where silabos.silabo_id = ${syllabusId}::uuid`
    },
  }
}

export function draftFieldStoreOn(executor: Executor, transaction: <T>(work: (tx: DraftFieldTx) => Promise<T>) => Promise<T>): DraftFieldStore {
  return {
    syllabus: (id, userId) => syllabusFacts(executor, id, userId),
    transaction,
  }
}

export function createDraftFieldStore(prisma: PrismaService): DraftFieldStore {
  return draftFieldStoreOn(prisma, (work) => inTransaction(prisma, (tx) => work(draftTx(tx))))
}

export { draftTx }
