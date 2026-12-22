import { Inject, Injectable } from "@nestjs/common"
import { type Db, TRANSACTION_OPTIONS } from "../../prisma/db"
import { PrismaService } from "../../prisma/prisma.service"
import { hasRows } from "../../prisma/sql"
import { phpShape } from "../../server/configuration/phpValues"
import type { TemplateProvisionStore } from "../../server/configuration/templateProvisioner"
import type { TemplateDefinition } from "../../server/configuration/templateRuntime"

export async function createTemplateOn(db: Db, templateId: string, definition: TemplateDefinition): Promise<boolean> {
  if (await hasRows(db.$queryRaw<{ id: string }[]>`select plantilla_id::text as id from plantilla_silabo limit 1 for update`)) return false
  await db.$executeRaw`insert into plantilla_silabo (plantilla_id, definicion_plantilla) values (${templateId}::uuid, ${JSON.stringify(phpShape(definition))}::json)`
  return true
}

@Injectable()
export class TemplateProvisionRepository {
  readonly store: TemplateProvisionStore

  constructor(@Inject(PrismaService) prisma: PrismaService) {
    this.store = {
      templateLocked: () => hasRows(prisma.convocatorias_universidad.findMany({ where: { estado_convocatoria_universidad: "en_curso" }, select: { convocatoria_universidad_id: true }, take: 1 })),
      createTemplate: (templateId, definition) => prisma.$transaction((tx) => createTemplateOn(tx, templateId, definition), TRANSACTION_OPTIONS),
    }
  }
}
