import { Inject, Injectable } from "@nestjs/common"
import { PrismaService } from "../../prisma/prisma.service"
import { allowAiReadingOn, allowedAiKeysOn } from "../../server/ai/readPermissionStore"
import { phpShape, type PhpRecord } from "../../server/configuration/phpValues"
import type { LiveTemplateState, ProvisionStore, ProvisionTx } from "../../server/configuration/templateProvisioner"
import type { TemplateDefinition } from "../../server/configuration/templateRuntime"
import { type Db, TRANSACTION_OPTIONS } from "../../prisma/db"
import { hasRows } from "../../prisma/sql"
import { structureStoreOn, structureTxOn } from "./template-structure.repository"

function definitionText(definition: TemplateDefinition): string {
  return JSON.stringify(phpShape(definition))
}

export async function liveStateOn(db: Db, templateId: string): Promise<LiveTemplateState> {
  const [row] = await db.$queryRaw<{ definition: string | null; blocks: number; fields: number }[]>`
    select definicion_plantilla::text as definition,
      (select count(*)::int from campos_plantilla where plantilla_id = ${templateId}::uuid and vigente_en_plantilla) as blocks,
      (select count(*)::int from definiciones_campo where plantilla_id = ${templateId}::uuid and vigente_en_plantilla) as fields
    from plantilla_silabo where plantilla_id = ${templateId}::uuid`
  return { definition: row?.definition ?? null, blocks: Number(row?.blocks ?? -1), fields: Number(row?.fields ?? -1) }
}

export function provisionTxOn(db: Db): ProvisionTx {
  const structure = structureTxOn(db)
  const created = new Set<string>()
  return {
    anyTemplate: () => hasRows(db.$queryRaw<{ id: string }[]>`select plantilla_id::text as id from plantilla_silabo limit 1 for update`),
    lockTemplate: (templateId) => structure.lockTemplate(templateId),
    async insertTemplate(templateId, definition) {
      await db.$executeRaw`insert into plantilla_silabo (plantilla_id, definicion_plantilla) values (${templateId}::uuid, ${definitionText(definition)}::json)`
      created.add(templateId)
    },
    createdHere: (templateId) => created.has(templateId),
    aiReadableKeys: (templateId) => allowedAiKeysOn(db, templateId),
    allowAiReading: (templateId, keys) => allowAiReadingOn(db, templateId, keys),
    async hasStructure(templateId) {
      return (
        (await hasRows(db.secciones_plantilla.findMany({ where: { plantilla_id: templateId, vigente_en_plantilla: true }, select: { seccion_plantilla_id: true }, take: 1 }))) &&
        (await hasRows(
          db.campos_plantilla.findMany({
            where: { plantilla_id: templateId, vigente_en_plantilla: true, secciones_plantilla: { vigente_en_plantilla: true } },
            select: { campo_plantilla_id: true },
            take: 1,
          }),
        )) &&
        (await hasRows(db.definiciones_campo.findMany({ where: { plantilla_id: templateId, vigente_en_plantilla: true }, select: { definicion_campo_id: true }, take: 1 })))
      )
    },
    syncDocument: (templateId, sections) => structure.syncDocument(templateId, sections),
    async suffixRetiredSections(templateId) {
      await db.$executeRaw`
        update secciones_plantilla
        set clave_seccion_plantilla = clave_seccion_plantilla || ('-' || substr(seccion_plantilla_id::text, 1, 8))
        where plantilla_id = ${templateId}::uuid and vigente_en_plantilla = false
          and right(clave_seccion_plantilla, 9) <> ('-' || substr(seccion_plantilla_id::text, 1, 8))`
    },
    insertField: (field) => structure.insertField({ ...field, content: phpShape(field.content) as PhpRecord }),
    async saveDefinition(templateId, definition) {
      await db.$executeRaw`update plantilla_silabo set definicion_plantilla = ${definitionText(definition)}::json where plantilla_id = ${templateId}::uuid`
    },
    async rewriteDefinitionText(templateId, definition) {
      const [row] = await db.$queryRaw<{ modified: string | null }[]>`select plantilla_modificada_en::text as modified from plantilla_silabo where plantilla_id = ${templateId}::uuid`
      await db.$executeRaw`update plantilla_silabo set definicion_plantilla = ${definitionText(definition)}::json where plantilla_id = ${templateId}::uuid`
      await db.$executeRaw`update plantilla_silabo set plantilla_modificada_en = ${row?.modified ?? null}::timestamptz where plantilla_id = ${templateId}::uuid`
    },
    liveState: (templateId) => liveStateOn(db, templateId),
    async coordinationFields(templateId) {
      const found = await db.definiciones_campo.findMany({
        where: {
          plantilla_id: templateId,
          vigente_en_plantilla: true,
          quien_llena_definicion_campo: { not: "institucional" },
          campos_plantilla: { vigente_en_plantilla: true },
        },
        select: { definicion_campo_id: true, campos_plantilla: { select: { clave_campo_plantilla: true } } },
      })
      return new Map(found.map((row) => [row.campos_plantilla.clave_campo_plantilla, row.definicion_campo_id]))
    },
    async moveSubjectValues(from, to) {
      await db.valores_campo.updateMany({ where: { definicion_campo_id: from, asignatura_id: { not: null } }, data: { definicion_campo_id: to } })
    },
  }
}

export function provisionStoreOn(db: Db, transaction: <T>(work: (tx: ProvisionTx) => Promise<T>) => Promise<T>): ProvisionStore {
  const structure = structureStoreOn(db, async () => {
    throw new Error("unused")
  })
  return { templateLocked: () => structure.templateLocked(), transaction }
}

@Injectable()
export class TemplateProvisionRepository {
  readonly store: ProvisionStore

  constructor(@Inject(PrismaService) prisma: PrismaService) {
    this.store = provisionStoreOn(prisma, (work) => prisma.$transaction((tx) => work(provisionTxOn(tx)), TRANSACTION_OPTIONS))
  }
}
