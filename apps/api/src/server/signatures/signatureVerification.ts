import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import { iso8601 } from "../../prisma/sql"
import { rowsOf } from "../syllabus/teacherSyllabusQueries"
import { PARALLEL_CODE, SUBJECT_CODE, SUBJECT_NAME, SYLLABUS_JOINS } from "../syllabus/syllabusSql"

export type PublicSignature = {
  code: string
  role: string
  holder: string
  /** La cédula del firmante con el centro oculto (17******63), o null si no está registrada. */
  holder_identification: string | null
  issuer: string
  serial: string
  signed_at: string
  certificate_valid_until: string
  subject: string
  subject_code: string
  parallel: string
  period: string
  career: string
}

/** Lo que decía el documento al firmarse; lo de hoy solo si esa versión no lo guardó. */
const signed = (path: string[], current: Prisma.Sql): Prisma.Sql => Prisma.sql`coalesce(revision.contenido_enviado #>> ${["academic_context", ...path]}::text[], ${current})`

const CODE_FORMAT = /^[0-9a-f]{20}$/

export async function publicSignature(db: Db, code: string): Promise<PublicSignature | null> {
  if (!CODE_FORMAT.test(code)) return null
  const [row] = await rowsOf<PublicSignature>(
    db,
    Prisma.sql`select firma.codigo_verificacion as code, firma.firmado_como as role, firma.nombre_en_certificado as holder,
        case when firmante.cedula_usuario is null then null else substr(firmante.cedula_usuario, 1, 2) || repeat('*', greatest(length(firmante.cedula_usuario) - 4, 0)) || right(firmante.cedula_usuario, 2) end as holder_identification,
        firma.entidad_emisora as issuer,
        firma.numero_certificado as serial, ${iso8601(Prisma.raw("firma.firmado_en"))} as signed_at, ${iso8601(Prisma.raw("firma.certificado_valido_hasta"))} as certificate_valid_until,
        ${signed(["subject", "name"], SUBJECT_NAME)} as subject, ${signed(["subject", "code"], SUBJECT_CODE)} as subject_code, ${signed(["parallel", "code"], PARALLEL_CODE)} as parallel,
        periodo.codigo_periodo_academico as period, ${signed(["career", "name"], Prisma.sql`carrera.nombre_carrera`)} as career
      from firmas_silabo firma left join usuarios firmante on firmante.usuario_id = firma.usuario_id inner join revisiones_silabo revision on revision.revision_silabo_id = firma.revision_silabo_id
        inner join silabos on silabos.silabo_id = firma.silabo_id ${SYLLABUS_JOINS}
      where firma.codigo_verificacion = ${code} limit 1`,
  )
  return row ?? null
}
