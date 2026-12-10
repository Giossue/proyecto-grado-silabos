import type { PrismaService } from "../../prisma/prisma.service"
import { type Db, TRANSACTION_OPTIONS } from "../../prisma/db"

export type TemplateFormParts = { formulario: unknown; documento: unknown }

export interface TemplateFormTx {
  lockedForm(templateId: string): Promise<unknown>
  saveForm(templateId: string, form: unknown): Promise<unknown>
  saveDocument(templateId: string, document: unknown): Promise<unknown>
}

export interface TemplateFormStore {
  parts(templateId: string): Promise<TemplateFormParts | null>
  transaction<T>(work: (tx: TemplateFormTx) => Promise<T>): Promise<T>
}

const decoded = (text: string | undefined): unknown => (text === undefined ? null : JSON.parse(text))

export async function templateFormPartsOn(db: Db, templateId: string): Promise<TemplateFormParts | null> {
  const [row] = await db.$queryRaw<{ form: string; document: string }[]>`
    select formulario_plantilla::text as form, documento_plantilla::text as document
    from plantilla_silabo where plantilla_id = ${templateId}::uuid`
  return row === undefined ? null : { formulario: decoded(row.form), documento: decoded(row.document) }
}

export function templateFormTxOn(db: Db): TemplateFormTx {
  return {
    async lockedForm(templateId) {
      const [row] = await db.$queryRaw<{ form: string }[]>`
        select formulario_plantilla::text as form from plantilla_silabo where plantilla_id = ${templateId}::uuid for update`
      return decoded(row?.form)
    },
    async saveForm(templateId, form) {
      const [row] = await db.$queryRaw<{ saved: string }[]>`
        update plantilla_silabo set formulario_plantilla = ${JSON.stringify(form)}::jsonb
        where plantilla_id = ${templateId}::uuid returning formulario_plantilla::text as saved`
      return decoded(row?.saved)
    },
    async saveDocument(templateId, document) {
      const [row] = await db.$queryRaw<{ saved: string }[]>`
        update plantilla_silabo set documento_plantilla = ${JSON.stringify(document)}::jsonb
        where plantilla_id = ${templateId}::uuid returning documento_plantilla::text as saved`
      return decoded(row?.saved)
    },
  }
}

export function createTemplateFormStore(prisma: PrismaService): TemplateFormStore {
  return {
    parts: (templateId) => templateFormPartsOn(prisma, templateId),
    transaction: (work) => prisma.$transaction((tx) => work(templateFormTxOn(tx)), TRANSACTION_OPTIONS),
  }
}
