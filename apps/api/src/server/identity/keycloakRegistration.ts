import { Prisma } from "../../generated/prisma/client"
import type { PrismaService } from "../../prisma/prisma.service"
import { uuid7 } from "../http/uuid7"

export type InstitutionalAccounts = {
  register(email: string, name: string): Promise<void>
}

export function institutionalAccounts(db: Pick<PrismaService, "$executeRaw">): InstitutionalAccounts {
  return {
    async register(email, name) {
      await db.$executeRaw(Prisma.sql`insert into usuarios (usuario_id, nombre_usuario, correo_electronico, correo_verificado_en, usuario_activo)
        select ${uuid7()}::uuid, ${name}, ${email}, now(), true
        where not exists (select 1 from usuarios where lower(correo_electronico) = ${email})
        on conflict (correo_electronico) do nothing`)
    },
  }
}
