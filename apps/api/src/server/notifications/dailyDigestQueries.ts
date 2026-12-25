import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import { fromEpoch, institutionDateSql, jsonText } from "../../prisma/sql"
import { phpJsonDecode } from "../configuration/phpValues"
import { LIBRARY_FROM, LIBRARY_PENDING_SQL } from "../library/reviewQueries"
import { reviewConditions } from "../syllabus/coordinationReviewQueries"
import { convocationWhere } from "../syllabus/syllabusSql"
import type { DigestPending, DigestPerson, DigestUnread } from "./dailyDigest"
import { currentNotice } from "./visibility"

// Only an open process within its delivery date asks anything of anyone: nothing while paused, finished or past due.
// An extension moves the delivery date, so the summary comes back with it.
function openOn(today: string): Prisma.Sql {
  const running = Prisma.sql`exists (select 1 from convocatorias_universidad proceso_abierto
    where proceso_abierto.convocatoria_universidad_id = convocatoria_filtro.convocatoria_universidad_id and proceso_abierto.estado_convocatoria_universidad = 'en_curso'
      and ${institutionDateSql(Prisma.raw("proceso_abierto.fecha_entrega"))} >= ${today})`
  return convocationWhere(Prisma.sql`convocatoria_filtro.estado_convocatoria_carrera = 'en_curso' and ${running}`)
}

const PERSON = Prisma.sql`usuarios.usuario_id::text as id, usuarios.nombre_usuario as name, usuarios.correo_electronico as email,
  ${jsonText(Prisma.raw("usuarios.preferencias_correo_usuario"))} as preferences`

type PersonRow = Omit<DigestPerson, "preferences"> & { preferences: string | null }
type PendingRow = PersonRow & { syllabi: number }

const personOf = ({ id, name, email, preferences }: PersonRow): DigestPerson => ({ id, name, email, preferences: phpJsonDecode(preferences) })
const pendingFor = (role: string, rows: PendingRow[]): DigestPending[] => rows.map((row) => ({ role, person: personOf(row), syllabi: Number(row.syllabi) }))

/** Accounts not activated yet are included: they may already have syllabi waiting. */
export async function digestPendingOn(db: Db, today: string, userId?: string): Promise<DigestPending[]> {
  const open = openOn(today)
  const onlyUser = userId === undefined ? Prisma.sql`true` : Prisma.sql`usuarios.usuario_id = ${userId}::uuid`
  const teachers = await db.$queryRaw<PendingRow[]>`select ${PERSON}, pendientes.total as syllabi from usuarios
    cross join lateral (select count(distinct silabos.silabo_id)::int as total from docentes_vigentes_silabo
      inner join silabos on silabos.silabo_id = docentes_vigentes_silabo.silabo_id
      where docentes_vigentes_silabo.usuario_id = usuarios.usuario_id and
        (silabos.estado_silabo in ('sin_iniciar', 'borrador', 'correccion_solicitada') or
          (silabos.estado_silabo = 'en_revision' and exists (
            select 1 from revisiones_silabo revision join aprobaciones_silabo on aprobaciones_silabo.revision_silabo_id = revision.revision_silabo_id
              join envios_biblioteca envio on envio.revision_silabo_id = revision.revision_silabo_id and envio.verificado_en is not null
            where revision.silabo_id = silabos.silabo_id and revision.firma_docente_final
              and revision.revision_silabo_id = (select r.revision_silabo_id from revisiones_silabo r where r.silabo_id = silabos.silabo_id order by r.numero_revision desc limit 1)
          ))) and ${open}) pendientes
    where usuarios.usuario_activo = true and ${onlyUser} and pendientes.total > 0`

  const coordinations = await db.$queryRaw<(PersonRow & { careerId: string })[]>`select ${PERSON}, asignaciones_rol.carrera_id::text as "careerId" from usuarios
    inner join asignaciones_rol on asignaciones_rol.usuario_id = usuarios.usuario_id
    where usuarios.usuario_activo = true and ${onlyUser} and asignaciones_rol.asignacion_rol_activa = true and asignaciones_rol.rol = 'coordinador'`
  const coordinators: PendingRow[] = []
  for (const { careerId, ...person } of coordinations) {
    const [waiting] = await db.$queryRaw<{ total: number }[]>`select count(*)::int as total from silabos where ${reviewConditions({ careerId, search: "" })} and ${open}`
    if (Number(waiting?.total ?? 0) > 0) coordinators.push({ ...person, syllabi: Number(waiting!.total) })
  }

  // The library queue names the syllabus «silabo»; the open-process rule is written for «silabos».
  const librarians = await db.$queryRaw<PendingRow[]>`select ${PERSON}, pendientes.total as syllabi from usuarios
    cross join (select count(distinct silabo.silabo_id)::int as total ${LIBRARY_FROM} where ${LIBRARY_PENDING_SQL}
      and exists (select 1 from silabos where silabos.silabo_id = silabo.silabo_id and ${open})) pendientes
    where usuarios.usuario_activo = true and ${onlyUser}
      and exists (select 1 from asignaciones_rol where asignaciones_rol.usuario_id = usuarios.usuario_id
        and asignaciones_rol.asignacion_rol_activa = true and asignaciones_rol.rol = 'bibliotecario')
      and pendientes.total > 0`

  return [...pendingFor("docente", teachers), ...pendingFor("coordinador", coordinators), ...pendingFor("bibliotecario", librarians)]
}

/** Teachers, coordinators and librarians with notices they have not read, received since the given moment. */
export async function digestUnreadOn(db: Db, since: number): Promise<DigestUnread[]> {
  const rows = await db.$queryRaw<(PersonRow & { roles: string[]; notices: number })[]>`select ${PERSON}, papeles.roles, avisos.total as notices from usuarios
    cross join lateral (select array_agg(distinct asignaciones_rol.rol::text) as roles from asignaciones_rol
      where asignaciones_rol.usuario_id = usuarios.usuario_id and asignaciones_rol.asignacion_rol_activa = true
        and asignaciones_rol.rol in ('docente', 'coordinador', 'bibliotecario')) papeles
    cross join lateral (select count(*)::int as total from notificaciones
      where notificaciones.usuario_id = usuarios.usuario_id and notificaciones.leido_en is null and notificaciones.notificado_en >= ${fromEpoch(since)}
        and ${currentNotice("notificaciones")}) avisos
    where usuarios.usuario_activo = true and papeles.roles is not null and avisos.total > 0`
  return rows.map((row) => ({ person: personOf(row), roles: row.roles, notices: Number(row.notices) }))
}
