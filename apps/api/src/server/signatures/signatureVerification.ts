import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import { iso8601 } from "../../prisma/sql"
import { rowsOf } from "../syllabus/teacherSyllabusQueries"
import { PARALLEL_CODE, SUBJECT_CODE, SUBJECT_NAME, SYLLABUS_JOINS } from "../syllabus/syllabusSql"

export type PublicSignature = {
  code: string
  role: string
  holder: string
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

const CODE_FORMAT = /^[0-9a-f]{20}$/

export async function publicSignature(db: Db, code: string): Promise<PublicSignature | null> {
  if (!CODE_FORMAT.test(code)) return null
  const [row] = await rowsOf<PublicSignature>(
    db,
    Prisma.sql`select firma.codigo_verificacion as code, firma.firmado_como as role, firma.nombre_en_certificado as holder, firma.entidad_emisora as issuer,
        firma.numero_certificado as serial, ${iso8601(Prisma.raw("firma.firmado_en"))} as signed_at, ${iso8601(Prisma.raw("firma.certificado_valido_hasta"))} as certificate_valid_until,
        ${SUBJECT_NAME} as subject, ${SUBJECT_CODE} as subject_code, ${PARALLEL_CODE} as parallel, periodo.codigo_periodo_academico as period, carrera.nombre_carrera as career
      from firmas_silabo firma inner join silabos on silabos.silabo_id = firma.silabo_id ${SYLLABUS_JOINS}
      where firma.codigo_verificacion = ${code} limit 1`,
  )
  return row ?? null
}
