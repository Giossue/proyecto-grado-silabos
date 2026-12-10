import type { PrismaService } from "../../prisma/prisma.service"
import { type Db, TRANSACTION_OPTIONS } from "../../prisma/db"
import { insertStoredObject } from "../academic/supportDocumentWriteStore"
import type { StoredObjectInput } from "../academic/supportDocumentWrites"

export type StoredTemplateDocument = { id: string; disk: string; path: string }

export type TemplateFormParts = { formulario: unknown; documento: StoredTemplateDocument | null }

export interface TemplateFormTx {
  lockedTemplate(templateId: string): Promise<TemplateFormParts | null>
  saveForm(templateId: string, form: unknown): Promise<unknown>
  insertObject(row: StoredObjectInput): Promise<void>
  saveDocument(templateId: string, objectId: string): Promise<void>
  deleteUnusedObject(objectId: string): Promise<boolean>
}

export interface TemplateFormStore {
  parts(templateId: string): Promise<TemplateFormParts | null>
  transaction<T>(work: (tx: TemplateFormTx) => Promise<T>): Promise<T>
}

type PartsRow = { form: string; id: string | null; disk: string | null; path: string | null }

const decoded = (text: string | undefined): unknown => (text === undefined ? null : JSON.parse(text))

function partsOf(row: PartsRow | undefined): TemplateFormParts | null {
  if (row === undefined) return null
  const documento = row.id === null || row.disk === null || row.path === null ? null : { id: row.id, disk: row.disk, path: row.path }
  return { formulario: decoded(row.form), documento }
}

export async function templateFormPartsOn(db: Db, templateId: string): Promise<TemplateFormParts | null> {
  const [row] = await db.$queryRaw<PartsRow[]>`
    select plantilla_silabo.formulario_plantilla::text as form, archivos.archivo_id::text as id, archivos.disco as disk, archivos.ruta_archivo as path
    from plantilla_silabo left join archivos on archivos.archivo_id = plantilla_silabo.documento_archivo_id
    where plantilla_silabo.plantilla_id = ${templateId}::uuid`
  return partsOf(row)
}

export function templateFormTxOn(db: Db): TemplateFormTx {
  return {
    async lockedTemplate(templateId) {
      const [row] = await db.$queryRaw<PartsRow[]>`
        select plantilla_silabo.formulario_plantilla::text as form, archivos.archivo_id::text as id, archivos.disco as disk, archivos.ruta_archivo as path
        from plantilla_silabo left join archivos on archivos.archivo_id = plantilla_silabo.documento_archivo_id
        where plantilla_silabo.plantilla_id = ${templateId}::uuid for update of plantilla_silabo`
      return partsOf(row)
    },
    async saveForm(templateId, form) {
      const [row] = await db.$queryRaw<{ saved: string }[]>`
        update plantilla_silabo set formulario_plantilla = ${JSON.stringify(form)}::jsonb
        where plantilla_id = ${templateId}::uuid returning formulario_plantilla::text as saved`
      return decoded(row?.saved)
    },
    insertObject: (row) => insertStoredObject(db, row),
    async saveDocument(templateId, objectId) {
      await db.$executeRaw`update plantilla_silabo set documento_archivo_id = ${objectId}::uuid where plantilla_id = ${templateId}::uuid`
    },
    async deleteUnusedObject(objectId) {
      const deleted = await db.$executeRaw`
        delete from archivos where archivo_id = ${objectId}::uuid
          and not exists (select 1 from revisiones_silabo where contenido_enviado -> 'word_document' ->> 'id' = ${objectId})
          and not exists (select 1 from silabos where datos_academicos_silabo -> 'closed_document' -> 'word_document' ->> 'id' = ${objectId})`
      return deleted > 0
    },
  }
}

export function createTemplateFormStore(prisma: PrismaService): TemplateFormStore {
  return {
    parts: (templateId) => templateFormPartsOn(prisma, templateId),
    transaction: (work) => prisma.$transaction((tx) => work(templateFormTxOn(tx)), TRANSACTION_OPTIONS),
  }
}
