import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import { formTemplate, storedForm } from "../configuration/formTemplate"
import { isRecord, phpCount, phpJsonDecode } from "../configuration/phpValues"
import { officialDefinition } from "../configuration/officialTemplate"
import type { SyllabusTemplate } from "../configuration/templatePresentation"
import { trustedDefinition } from "../configuration/templateRuntime"

export interface TemplateStore {
  template(): Promise<SyllabusTemplate | null>
}

type TemplateRow = { id: string; modifiedAt: string | null; definition: string | null; form: string }

async function templateRow(db: Db, lock: boolean): Promise<(Omit<SyllabusTemplate, "sections" | "form"> & { form: string }) | null> {
  const [row] = await db.$queryRaw<TemplateRow[]>`
    select plantilla_id::text as id, plantilla_modificada_en::text as "modifiedAt", definicion_plantilla::text as definition, formulario_plantilla::text as form
    from plantilla_silabo limit 1 ${lock ? Prisma.sql`for update` : Prisma.empty}`
  if (!row) return null
  const decoded = phpJsonDecode(row.definition)
  return { ...row, definition: isRecord(decoded) && phpCount(decoded) > 0 ? trustedDefinition(decoded) : officialDefinition() }
}

export async function loadTemplate(db: Db, lock = false): Promise<SyllabusTemplate | null> {
  const row = await templateRow(db, lock)
  return row === null ? null : formTemplate(row, storedForm(JSON.parse(row.form)))
}

export function createTemplateStore(db: Db): TemplateStore {
  return { template: () => loadTemplate(db) }
}
