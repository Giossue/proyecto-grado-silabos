import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import { epochText, hasRows } from "../../prisma/sql"
import { createTemplateStore } from "../shared/templateStore"
import { uuid7 } from "../http/uuid7"
import { notificationScope, recipientsOn, type Mail } from "../notifications/queries"
import type { AfterCommit } from "../queue/dispatch"
import { openActiveCareers, openCareerInProgressProcess, type ConvocationWriteTx, type InProgressProcess } from "./convocationWrites"
import { InProgressWork } from "./inProgressWork"
import { TEMPLATE_WITHOUT_DOCUMENT, templateProblem } from "./processes"
import { failModelNotFound } from "../http/failures"
import { MODELS } from "../http/models"
import { careerLabelSql } from "./syllabusSql"
import { rowsOf } from "./teacherSyllabusQueries"

export async function institutionalTemplateProblem(executor: Db, errorKey: string): Promise<string | null> {
  const template = await createTemplateStore(executor).template()
  if (template === null) failModelNotFound(MODELS.template)
  return templateProblem(template, template.definition, errorKey) ?? ((await templateHasDocument(executor)) ? null : TEMPLATE_WITHOUT_DOCUMENT)
}

export function templateHasDocument(executor: Db): Promise<boolean> {
  return hasRows(
    rowsOf(executor, Prisma.sql`select plantilla_silabo.plantilla_id from plantilla_silabo where plantilla_silabo.documento_archivo_id is not null limit 1`),
  )
}

export async function facultiesWithoutLogo(executor: Db): Promise<string[]> {
  const rows = await rowsOf<{ name: string }>(
    executor,
    Prisma.sql`select facultades.nombre_facultad as name from facultades
      where facultades.facultad_activa = true and not exists (select archivos.archivo_id from archivos
        where archivos.archivo_id = facultades.logo_archivo_id and archivos.categoria = 'logo_facultad')
      order by facultades.nombre_facultad asc`,
  )
  return rows.map((row) => row.name)
}

export function convocationWriteTx(executor: Db, afterCommit: AfterCommit, now: number, mail?: Mail): ConvocationWriteTx {
  const work = new InProgressWork(executor, afterCommit)
  const recipients = recipientsOn(executor)
  return {
    notifications: notificationScope(executor, afterCommit, now, mail),
    generateConvocation: (id, options) => work.generateConvocation(id, options),
    teacherSyllabusCounts: (ids) => recipients.teacherSyllabusCounts(ids),
    async activeCareerIds() {
      const rows = await rowsOf<{ id: string }>(
        executor,
        Prisma.sql`select carreras.carrera_id::text as id from carreras where carreras.carrera_activa = true order by carreras.carrera_id asc`,
      )
      return rows.map((row) => row.id)
    },
    async careerHasConvocation(careerId, processId) {
      return hasRows(
        rowsOf(
          executor,
          Prisma.sql`select convocatorias_carreras.convocatoria_carrera_id from convocatorias_carreras
            where (convocatorias_carreras.carrera_id = ${careerId}::uuid and convocatorias_carreras.convocatoria_universidad_id = ${processId}::uuid
              and exists (select convocatorias_universidad.convocatoria_universidad_id from convocatorias_universidad
                where convocatorias_universidad.convocatoria_universidad_id = convocatorias_carreras.convocatoria_universidad_id))
            limit 1`,
        ),
      )
    },
    async createConvocation(careerId, processId) {
      const id = uuid7()
      await executor.$executeRaw`insert into convocatorias_carreras (convocatoria_carrera_id, carrera_id, estado_convocatoria_carrera, convocatoria_universidad_id)
        values (${id}::uuid, ${careerId}::uuid, ${"en_curso"}, ${processId}::uuid)`
      return id
    },
    async lockConvocation(id) {
      const [row] = await rowsOf<{ id: string; careerId: string; careerLabel: string; state: string; processState: string; dueAt: string }>(
        executor,
        Prisma.sql`select convocatorias_carreras.convocatoria_carrera_id::text as id, convocatorias_carreras.carrera_id::text as "careerId",
            ${careerLabelSql("carreras")} as "careerLabel", convocatorias_carreras.estado_convocatoria_carrera as state,
            convocatorias_universidad.estado_convocatoria_universidad as "processState", ${epochText(Prisma.raw("convocatorias_universidad.fecha_entrega"))} as "dueAt"
          from convocatorias_carreras
          inner join convocatorias_universidad on convocatorias_universidad.convocatoria_universidad_id = convocatorias_carreras.convocatoria_universidad_id
          inner join carreras on carreras.carrera_id = convocatorias_carreras.carrera_id
          where convocatorias_carreras.convocatoria_carrera_id = ${id}::uuid limit 1 for update of convocatorias_carreras`,
      )
      return row ? { ...row, dueAt: Number(row.dueAt) } : null
    },
    async lockInProgressProcess() {
      const [row] = await rowsOf<InProgressProcess>(
        executor,
        Prisma.sql`select convocatorias_universidad.convocatoria_universidad_id::text as id, convocatorias_universidad.estado_convocatoria_universidad as state
          from convocatorias_universidad where convocatorias_universidad.estado_convocatoria_universidad in (${"en_curso"}, ${"pausado"})
          order by convocatorias_universidad.convocatoria_universidad_id asc limit 1 for share`,
      )
      return row ?? null
    },
  }
}

export type CareerOpening = {
  openActiveCareers(processId: string): Promise<string[]>
  openCareer(careerId: string): Promise<string | null>
}

export function careerOpeningOn(executor: Db, afterCommit: AfterCommit, now: number, mail?: Mail): CareerOpening {
  const tx = () => convocationWriteTx(executor, afterCommit, now, mail)
  return {
    openActiveCareers: (processId) => openActiveCareers(tx(), { id: processId, state: "en_curso" }),
    openCareer: (careerId) => openCareerInProgressProcess(tx(), careerId),
  }
}
