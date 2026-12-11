import type { PrismaService } from "../../prisma/prisma.service"
import { type Db, TRANSACTION_OPTIONS } from "../../prisma/db"
import { jsonbValue } from "../../prisma/sql"
import type { SyllabusTemplate } from "../configuration/templatePresentation"
import { loadTemplate } from "../shared/templateStore"

export interface AiReadPermissionTx {
  lockTemplate(templateId: string): Promise<SyllabusTemplate | null>
  allowedKeys(templateId: string): Promise<Set<string>>
  save(templateId: string, key: string, allowed: boolean): Promise<void>
}

export interface AiReadPermissionStore {
  allowedKeys(templateId: string): Promise<Set<string>>
  transaction<T>(work: (tx: AiReadPermissionTx) => Promise<T>): Promise<T>
}

type StoredForm = { secciones?: { preguntas?: { clave: string; ia_puede_leer: boolean }[] }[] }

async function storedFormOn(db: Db, templateId: string): Promise<StoredForm> {
  const [row] = await db.$queryRaw<{ form: string }[]>`select formulario_plantilla::text as form from plantilla_silabo where plantilla_id = ${templateId}::uuid`
  return row === undefined ? {} : (JSON.parse(row.form) as StoredForm)
}

const questionsOf = (form: StoredForm) => (form.secciones ?? []).flatMap((section) => section.preguntas ?? [])

async function allowedKeysOn(db: Db, templateId: string): Promise<Set<string>> {
  return new Set(questionsOf(await storedFormOn(db, templateId)).flatMap(({ clave, ia_puede_leer }) => (ia_puede_leer ? [clave] : [])))
}

async function saveAiPermissionOn(db: Db, templateId: string, key: string, allowed: boolean): Promise<void> {
  const form = await storedFormOn(db, templateId)
  const question = questionsOf(form).find(({ clave }) => clave === key)
  if (question === undefined) return
  question.ia_puede_leer = allowed
  await db.$executeRaw`update plantilla_silabo set formulario_plantilla = ${jsonbValue(JSON.stringify(form))} where plantilla_id = ${templateId}::uuid`
}

function permissionTxOn(db: Db): AiReadPermissionTx {
  return {
    async lockTemplate(templateId) {
      const template = await loadTemplate(db, true)
      return template?.id === templateId ? template : null
    },
    allowedKeys: (templateId) => allowedKeysOn(db, templateId),
    save: (templateId, key, allowed) => saveAiPermissionOn(db, templateId, key, allowed),
  }
}

export function createAiReadPermissionStore(prisma: PrismaService): AiReadPermissionStore {
  return {
    allowedKeys: (templateId) => allowedKeysOn(prisma, templateId),
    transaction: (work) => prisma.$transaction((tx) => work(permissionTxOn(tx)), TRANSACTION_OPTIONS),
  }
}
