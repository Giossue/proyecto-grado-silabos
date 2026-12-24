import type { Db } from "../../prisma/db"

export type RequiredDocuments = { required: number; missing: string[] }

/** The support documents a career must upload, or Administration for every career when there is no career, and the names of those not uploaded yet. */
export async function requiredDocumentsOn(db: Db, careerId: string | null): Promise<RequiredDocuments> {
  const [row] = await db.$queryRaw<RequiredDocuments[]>`select count(*)::int as required,
      coalesce(array_agg(tipo.nombre_tipo::text order by lower(tipo.nombre_tipo)) filter (where documento.documento_apoyo_id is null), '{}') as missing
    from tipos_documento_apoyo tipo
      left join documentos_apoyo documento on documento.tipo_documento_apoyo_id = tipo.tipo_documento_apoyo_id and documento.carrera_id is not distinct from ${careerId}::uuid
    where tipo.tipo_obligatorio and tipo.tipo_institucional = ${careerId === null}`
  return row ?? { required: 0, missing: [] }
}
