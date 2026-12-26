import { optionBankUsesOn, type BankUse } from "../academic/optionBankImpact"
import type { PrismaService } from "../../prisma/prisma.service"
import { type Db, TRANSACTION_OPTIONS } from "../../prisma/db"
import { insertStoredObject } from "../academic/supportDocumentWriteStore"
import type { StoredObjectInput } from "../academic/supportDocumentWrites"

export type StoredTemplateDocument = { id: string; disk: string; path: string }

export type TemplateFormParts = { formulario: unknown; documento: StoredTemplateDocument | null }

export interface TemplateFormTx {
  lockedTemplate(templateId: string): Promise<TemplateFormParts | null>
  saveForm(templateId: string, form: unknown): Promise<unknown>
  bankUses?(targets: readonly string[]): Promise<BankUse[]>
  insertObject(row: StoredObjectInput): Promise<void>
  saveDocument(templateId: string, objectId: string): Promise<void>
  /** Borra los Word anteriores que ningún sílabo enviado o de un proceso finalizado usó. */
  deleteUnusedDocuments(keepId: string): Promise<StoredTemplateDocument[]>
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
    bankUses: (targets) => optionBankUsesOn(db, targets),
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
    async deleteUnusedDocuments(keepId) {
      // Un Word solo pudo usarse después de guardarse: el «case» mira primero la fecha y no abre el contenido de los sílabos más antiguos.
      return db.$queryRaw<StoredTemplateDocument[]>`delete from archivos where categoria = 'documento_plantilla' and archivo_id <> ${keepId}::uuid
          and not exists (select 1 from revisiones_silabo revision
            where case when revision.enviado_en >= archivos.almacenado_en - interval '1 day' then revision.contenido_enviado -> 'word_document' ->> 'id' = archivos.archivo_id::text end)
          and not exists (select 1 from silabos
              inner join convocatorias_carreras convocatoria on convocatoria.convocatoria_carrera_id = silabos.convocatoria_carrera_id
              inner join convocatorias_universidad proceso on proceso.convocatoria_universidad_id = convocatoria.convocatoria_universidad_id
            where case when coalesce(proceso.finalizada_en, now()) >= archivos.almacenado_en - interval '1 day'
              then silabos.datos_academicos_silabo -> 'closed_document' -> 'word_document' ->> 'id' = archivos.archivo_id::text end)
        returning archivo_id::text as id, disco as disk, ruta_archivo as path`
    },
  }
}

export function createTemplateFormStore(prisma: PrismaService): TemplateFormStore {
  return {
    parts: (templateId) => templateFormPartsOn(prisma, templateId),
    transaction: (work) => prisma.$transaction((tx) => work(templateFormTxOn(tx)), TRANSACTION_OPTIONS),
  }
}
