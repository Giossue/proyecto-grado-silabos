import { Prisma } from "../../generated/prisma/client"
import type { PrismaService } from "../../prisma/prisma.service"
import { uuid7 } from "../http/uuid7"
import { ROLE_LIBRARIAN } from "./accountRules"

export type KeycloakPerson = { email: string; name: string; groups: string[] }

export type InstitutionalAccess = {
  authorizedUserId(person: KeycloakPerson): Promise<string | null>
}

// Grupos del personal de la UEB que Keycloak manda en el claim `rol`, y el rol que recibe cada uno al entrar.
// Los docentes no reciben rol aquí: la base exige carrera para el rol docente, así que los agrega su coordinador.
const STAFF_GROUPS: Record<string, string | null> = {
  d_titulares: null,
  d_contratados: null,
  d_nivelacion: null,
  administrativos: ROLE_LIBRARIAN,
}

const groupKey = (group: string) => group.trim().replace(/^\/+|\/+$/g, "").toLowerCase()

export function staffGroup(groups: string[]): { role: string | null } | null {
  const staff = groups.map(groupKey).filter((group) => group in STAFF_GROUPS)
  if (staff.length === 0) return null
  return { role: staff.map((group) => STAFF_GROUPS[group]).find((role) => role !== null) ?? null }
}

// Solo entra el personal de la UEB. Si no existe se registra en `usuarios`; si su cuenta está desactivada, no entra.
export function institutionalAccess(db: Pick<PrismaService, "$transaction">): InstitutionalAccess {
  return {
    async authorizedUserId({ email, name, groups }) {
      const staff = staffGroup(groups)
      if (staff === null) return null
      return db.$transaction(async (tx) => {
        await tx.$executeRaw(Prisma.sql`insert into usuarios (usuario_id, nombre_usuario, correo_electronico, correo_verificado_en, usuario_activo)
          select ${uuid7()}::uuid, ${name.slice(0, 255)}, ${email}, now(), true
          where not exists (select 1 from usuarios where lower(correo_electronico) = ${email})
          on conflict (correo_electronico) do nothing`)
        const [user] = await tx.$queryRaw<{ usuario_id: string }[]>(Prisma.sql`select usuario_id from usuarios
          where lower(correo_electronico) = ${email} and usuario_activo = true limit 1`)
        if (!user) return null
        if (staff.role !== null) {
          // Igual que las asignaciones que hace Administración; un bibliotecario no puede ser también docente ni coordinador.
          await tx.$executeRaw(Prisma.sql`insert into asignaciones_rol (asignacion_rol_id, usuario_id, carrera_id, asignacion_rol_activa, asignado_en, rol)
            select ${uuid7()}::uuid, ${user.usuario_id}::uuid, null, true, now(), ${staff.role}
            where not exists (
              select 1 from asignaciones_rol
              where usuario_id = ${user.usuario_id}::uuid and asignacion_rol_activa = true
                and (rol = ${staff.role} or rol in ('docente', 'coordinador'))
            )`)
        }
        return String(user.usuario_id)
      })
    },
  }
}
