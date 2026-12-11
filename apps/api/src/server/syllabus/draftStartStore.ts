import { Prisma } from "../../generated/prisma/client"
import { inTransaction } from "../../prisma/db"
import type { PrismaService } from "../../prisma/prisma.service"
import { fromEpoch } from "../../prisma/sql"
import { createLogoStore } from "../shared/logoStore"
import { createTemplateStore } from "../shared/templateStore"
import type { DraftStartTx } from "./draftStart"
import { draftTx } from "./draftFieldStore"
import { syllabusDetailStoreOn } from "./syllabusDetailQueries"
import { authoredBySql, SYLLABUS_EXISTS } from "./syllabusSql"
import { withCarriedAnswers } from "./teacherFields"
import { rowsOf, type Executor } from "./teacherSyllabusQueries"

export function draftStartTx(executor: Executor): DraftStartTx {
  const { lockSyllabus, templateForm, storedAnswers, saveAnswers } = draftTx(executor)
  return {
    lockSyllabus,
    templateForm,
    storedAnswers,
    saveAnswers,
    detail: syllabusDetailStoreOn(executor),
    templateStore: createTemplateStore(executor),
    logos: createLogoStore(executor),
    async previousPeriodSource(syllabusId, subjectId, userId) {
      const [row] = await rowsOf<{ id: string }>(
        executor,
        Prisma.sql`select silabos.silabo_id::text as id
          from silabos inner join paralelos paralelo on paralelo.paralelo_id = silabos.paralelo_id
          where silabos.silabo_id != ${syllabusId}::uuid and silabos.iniciado_en is not null and paralelo.asignatura_id = ${subjectId}::uuid
            and exists (select 1 from convocatorias_carreras cerrada where cerrada.convocatoria_carrera_id = silabos.convocatoria_carrera_id
              and cerrada.estado_convocatoria_carrera = 'cerrado'
              and exists (select 1 from convocatorias_universidad proceso where proceso.convocatoria_universidad_id = cerrada.convocatoria_universidad_id))
            and ${authoredBySql(userId)} and ${SYLLABUS_EXISTS}
          order by silabos.iniciado_en desc limit 1`,
      )
      return row?.id ?? null
    },
    withCarriedAnswers: (syllabusId, form, held) => withCarriedAnswers(executor, syllabusId, form, held),
    async start(syllabusId, now) {
      await executor.$executeRaw`update silabos set iniciado_en = ${fromEpoch(now)}, guardado_en = ${fromEpoch(now)}, version_borrador = 1
        where silabos.silabo_id = ${syllabusId}::uuid`
    },
    async copied(syllabusId, version, now) {
      await executor.$executeRaw`update silabos set estado_silabo = 'borrador', iniciado_en = coalesce(silabos.iniciado_en, ${fromEpoch(now)}), guardado_en = ${fromEpoch(now)},
          version_borrador = ${version}
        where silabos.silabo_id = ${syllabusId}::uuid`
    },
  }
}

export function createDraftStartStore(prisma: PrismaService) {
  return {
    detail: syllabusDetailStoreOn(prisma),
    transaction: <T>(work: (tx: DraftStartTx) => Promise<T>): Promise<T> => inTransaction(prisma, (tx) => work(draftStartTx(tx))),
  }
}
