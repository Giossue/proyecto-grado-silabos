import { SYLLABUS_STATES } from "@silabos/shared/lib/syllabusStates"
import { SYLLABUS_VISIBLE_STATUSES, type SyllabusVisibleStatus } from "@silabos/shared/lib/syllabusVisibleStatus"
import { Prisma } from "../../generated/prisma/client"

/**
 * El estado visible del sílabo se calcula aquí y en ningún otro sitio: así los filtros, el orden,
 * las colas y el detalle siempre dicen lo mismo, y se puede filtrar antes de paginar.
 * Las palabras y los colores viven en `@silabos/shared/lib/syllabusVisibleStatus`.
 */
export type VisibleStatusInputs = {
  /** `silabos.estado_silabo`. */
  state: Prisma.Sql
  /** Si el sílabo tiene alguna revisión. */
  hasRevision: Prisma.Sql
  /** Coordinación ya aprobó la última revisión. */
  approved: Prisma.Sql
  /** Biblioteca ya verificó la última revisión. */
  verified: Prisma.Sql
  /** La revisión espera la firma final del docente (las anteriores a esa regla terminan sin ella). */
  finalSignature: Prisma.Sql
  /** El docente ya firmó esa revisión: nunca se pide una firma hecha. */
  teacherSigned: Prisma.Sql
  /** `revisiones_silabo.correccion_etapa`: quién pidió la corrección. */
  correctionStage: Prisma.Sql
}

/**
 * Manda el estado guardado; los hechos de la revisión solo se miran cuando ese estado lo permite.
 * Un sílabo devuelto a borrador conserva aprobaciones viejas en su última revisión y aun así es borrador.
 */
export function visibleStatusSql(input: VisibleStatusInputs): Prisma.Sql {
  return Prisma.sql`case
    when ${input.state} = 'sin_iniciar' then 'sin_iniciar'
    when ${input.state} = 'borrador' then 'borrador'
    when ${input.state} = 'aprobado' then 'aprobado'
    when ${input.state} = 'correccion_solicitada' then case ${input.correctionStage}
        when 'coordinacion' then 'correccion_coordinacion'
        when 'biblioteca' then 'correccion_biblioteca'
        else 'correccion_solicitada' end
    when ${input.state} = 'en_revision' then case
        when not ${input.hasRevision} then 'en_revision'
        when not ${input.approved} then 'en_coordinacion'
        when not ${input.verified} then 'en_biblioteca'
        when ${input.finalSignature} and not ${input.teacherSigned} then 'pendiente_firma_docente'
        else 'en_revision' end
    else ${input.state} end`
}

/**
 * La forma de siempre: el sílabo y su última revisión ya unidos en la consulta.
 * `revision` puede venir de un `left join lateral`, y entonces no haber ninguna.
 */
export function visibleStatusOf(syllabus: string, revision: string): Prisma.Sql {
  const revisionId = Prisma.raw(`${revision}.revision_silabo_id`)
  const existsFor = (table: string, alias: string, extra: Prisma.Sql = Prisma.empty): Prisma.Sql =>
    Prisma.sql`exists (select 1 from ${Prisma.raw(table)} as ${Prisma.raw(alias)}
      where ${Prisma.raw(`${alias}.revision_silabo_id`)} = ${revisionId}${extra})`
  return visibleStatusSql({
    state: Prisma.raw(`${syllabus}.estado_silabo`),
    hasRevision: Prisma.sql`${revisionId} is not null`,
    approved: existsFor("aprobaciones_silabo", "aprobacion_visible"),
    verified: existsFor("envios_biblioteca", "envio_visible", Prisma.sql` and envio_visible.verificado_en is not null`),
    teacherSigned: existsFor("firmas_silabo", "firma_visible", Prisma.sql` and firma_visible.firmado_como = 'docente'`),
    finalSignature: Prisma.raw(`${revision}.firma_docente_final`),
    correctionStage: Prisma.raw(`${revision}.correccion_etapa`),
  })
}

/**
 * El estado visible como un valor suelto: se puede poner en un `select`, en un `where` o en un `order by`
 * sin unir nada, así los filtros y el orden ocurren antes de paginar.
 * La última revisión se busca por el índice `(silabo_id, numero_revision)`.
 */
export function visibleStatusScalar(syllabus: string): Prisma.Sql {
  return Prisma.sql`(select ${visibleStatusOf(syllabus, "revision_visible")} from (values (1)) as siempre_una_fila(uno)
    left join lateral (select * from revisiones_silabo as revision_ultima
      where ${Prisma.raw(`revision_ultima.silabo_id = ${syllabus}.silabo_id`)}
      order by revision_ultima.numero_revision desc limit 1) as revision_visible on true)`
}

/** Valores que solo salen de datos viejos o incompletos: no son parte del flujo normal. */
export const COMPATIBILITY_STATUSES = ["en_revision", "correccion_solicitada"]

/**
 * Filtrar por estado. Las direcciones guardadas traen los cinco nombres de siempre, que mandan;
 * los ocho nuevos filtran por el estado visible. Un nombre desconocido no devuelve nada.
 */
export function stateFilterSql(value: string, syllabus: string): Prisma.Sql {
  if (SYLLABUS_STATES.includes(value as never)) return Prisma.sql`${Prisma.raw(`${syllabus}.estado_silabo`)} = ${value}`
  if (SYLLABUS_VISIBLE_STATUSES.includes(value as SyllabusVisibleStatus)) return Prisma.sql`${visibleStatusScalar(syllabus)} = ${value}`
  return Prisma.sql`false`
}

/** Deja constancia cuando la proyección cae en un valor de compatibilidad, para poder arreglar el dato. */
export function warnOnCompatibilityStatus(status: string, syllabusId: string): void {
  if (!COMPATIBILITY_STATUSES.includes(status)) return
  console.warn("El estado visible de un sílabo cayó en un valor de compatibilidad.", { silabo_id: syllabusId, estado_visible: status })
}
