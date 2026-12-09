import { Prisma } from "../../generated/prisma/client"

export type SessionSubject = { syllabusId: string }

export function openSessionSql(userId: string, subject: SessionSubject): Prisma.Sql {
  return Prisma.sql`with sesion as (
    insert into sesiones_ia (sesion_ia_id, usuario_id, silabo_id) values (gen_random_uuid(), ${userId}::uuid, ${subject.syllabusId}::uuid)
    on conflict (usuario_id, silabo_id) where cerrada_en is null do update set usuario_id = excluded.usuario_id
    returning sesion_ia_id)`
}
