import { Prisma } from "../../generated/prisma/client"
import { institutionTimezone } from "../shared/clock"

/** Los avisos que el sistema muestra: los del último proceso o los de un periodo vigente que aún no tiene proceso. */
export function currentNotice(alias: string): Prisma.Sql {
  const period = Prisma.raw(`${alias}.periodo_academico_id`)
  return Prisma.sql`(
    ${period} in (
      select cu.periodo_academico_id from convocatorias_universidad cu
      where cu.convocatoria_universidad_id = (
        select latest.convocatoria_universidad_id from convocatorias_universidad latest
        order by latest.fecha_inicio desc, latest.convocatoria_universidad_id desc limit 1
      )
    )
    or (
      ${period} not in (select any_process.periodo_academico_id from convocatorias_universidad any_process)
      and ${period} in (
        select p.periodo_academico_id from periodos_academicos p
        where p.fecha_fin_periodo::date >= (now() at time zone ${institutionTimezone()})::date
      )
    )
  )`
}
