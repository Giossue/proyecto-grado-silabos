import { Prisma } from "../../generated/prisma/client"
import type { PrismaService } from "../../prisma/prisma.service"
import { uuid7 } from "../http/uuid7"

export type KeycloakPerson = { email: string; name: string; groups: string[] }

export type InstitutionalAccess = {
  authorizedUserId(person: KeycloakPerson): Promise<string | null>
}

// Grupos del personal de la UEB que Keycloak manda en el claim `rol`. Ninguno recibe un rol automático:
// Keycloak no distingue a un administrador de un bibliotecario dentro de Administrativos, y el rol docente exige
// carrera. Administración asigna Administrador o Bibliotecario, y el coordinador agrega a los docentes a su carrera.
const STAFF_GROUPS = new Set(["d_titulares", "d_contratados", "d_nivelacion", "administrativos"])

const groupKey = (group: string) => group.trim().replace(/^\/+|\/+$/g, "").toLowerCase()

export function isUebStaff(groups: string[]): boolean {
  return groups.some((group) => STAFF_GROUPS.has(groupKey(group)))
}

// Solo entra el personal de la UEB. Si no existe se registra en `usuarios`; si su cuenta está desactivada, no entra.
export function institutionalAccess(db: Pick<PrismaService, "$transaction">): InstitutionalAccess {
  return {
    async authorizedUserId({ email, name, groups }) {
      if (!isUebStaff(groups)) return null
      return db.$transaction(async (tx) => {
        await tx.$executeRaw(Prisma.sql`insert into usuarios (usuario_id, nombre_usuario, correo_electronico, correo_verificado_en, usuario_activo)
          select ${uuid7()}::uuid, ${name.slice(0, 255)}, ${email}, now(), true
          where not exists (select 1 from usuarios where lower(correo_electronico) = ${email})
          on conflict (correo_electronico) do nothing`)
        const [user] = await tx.$queryRaw<{ usuario_id: string }[]>(Prisma.sql`select usuario_id from usuarios
          where lower(correo_electronico) = ${email} and usuario_activo = true limit 1`)
        return user ? String(user.usuario_id) : null
      })
    },
  }
}
