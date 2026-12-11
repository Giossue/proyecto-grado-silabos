import type { PrismaService } from "../../prisma/prisma.service"
import { type Db, TRANSACTION_OPTIONS } from "../../prisma/db"
import { jsonbValue } from "../../prisma/sql"
import type { SyllabusTemplate } from "../configuration/templatePresentation"
import { loadBuilderTemplate } from "../shared/templateStore"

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

export async function allowedKeysOn(db: Db, templateId: string): Promise<Set<string>> {
  const keys = await allowedAiKeysOn(db, templateId)
  for (const { clave, ia_puede_leer } of questionsOf(await storedFormOn(db, templateId))) {
    if (ia_puede_leer) keys.add(clave)
    else keys.delete(clave)
  }
  return keys
}

export async function allowedAiKeysOn(db: Db, templateId: string): Promise<Set<string>> {
  const rows = await db.$queryRaw<{ key: string }[]>`
    select clave_campo_plantilla as key from campos_plantilla
    where plantilla_id = ${templateId}::uuid and vigente_en_plantilla and lectura_ia_permitida`
  return new Set(rows.map((row) => row.key))
}

export async function allowAiReadingOn(db: Db, templateId: string, keys: string[]): Promise<void> {
  await db.$executeRaw`
    update campos_plantilla set lectura_ia_permitida = true
    where plantilla_id = ${templateId}::uuid and vigente_en_plantilla and clave_campo_plantilla = any(${keys}::text[])`
}

export async function saveAiPermissionOn(db: Db, templateId: string, key: string, allowed: boolean): Promise<void> {
  await db.$executeRaw`
    update campos_plantilla set lectura_ia_permitida = ${allowed}
    where plantilla_id = ${templateId}::uuid and vigente_en_plantilla and clave_campo_plantilla = ${key}`
  const form = await storedFormOn(db, templateId)
  const question = questionsOf(form).find(({ clave }) => clave === key)
  if (question === undefined) return
  question.ia_puede_leer = allowed
  await db.$executeRaw`update plantilla_silabo set formulario_plantilla = ${jsonbValue(JSON.stringify(form))} where plantilla_id = ${templateId}::uuid`
}

function permissionTxOn(db: Db): AiReadPermissionTx {
  return {
    async lockTemplate(templateId) {
      const template = await loadBuilderTemplate(db, true)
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
