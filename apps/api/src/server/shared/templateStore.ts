import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import { formTemplate, storedForm } from "../configuration/formTemplate"
import { isRecord, phpCount, phpJsonDecode } from "../configuration/phpValues"
import { officialDefinition } from "../configuration/officialTemplate"
import type { SyllabusTemplate } from "../configuration/templatePresentation"
import { trustedDefinition } from "../configuration/templateRuntime"
import { deepFreeze } from "./frozen"

export interface TemplateStore {
  template(): Promise<SyllabusTemplate | null>
}

type TemplateRow = { id: string; modifiedAt: string | null; version?: string; definition: string | null; form: string | null }
type FormRow = { version?: string; form: string | null }

const VERSION = Prisma.sql`concat_ws(':', plantilla_silabo.xmin, plantilla_silabo.ctid, plantilla_silabo.actualizado_en)`

const changedSince = (version: string | null, column: Prisma.Sql): Prisma.Sql => (version === null ? column : Prisma.sql`case when ${VERSION} = ${version} then null else ${column} end`)

let keptTemplate: { version: string; template: SyllabusTemplate } | null = null
let keptForm: { version: string; form: unknown } | null = null

function drawTemplate({ id, modifiedAt, definition, form }: TemplateRow): SyllabusTemplate {
  const decoded = phpJsonDecode(definition)
  const trusted = isRecord(decoded) && phpCount(decoded) > 0 ? trustedDefinition(decoded) : officialDefinition()
  return deepFreeze(formTemplate({ id, modifiedAt, definition: trusted }, storedForm(JSON.parse(form ?? "null"))))
}

export async function loadTemplate(db: Db, lock = false): Promise<SyllabusTemplate | null> {
  const kept = lock ? null : keptTemplate
  const version = kept?.version ?? null
  const [row] = await db.$queryRaw<TemplateRow[]>`
    select plantilla_id::text as id, plantilla_modificada_en::text as "modifiedAt", ${VERSION} as version,
      ${changedSince(version, Prisma.sql`definicion_plantilla::text`)} as definition, ${changedSince(version, Prisma.sql`formulario_plantilla::text`)} as form
    from plantilla_silabo limit 1 ${lock ? Prisma.sql`for update` : Prisma.empty}`
  if (!row) return null
  if (kept !== null && row.version === kept.version) return kept.template
  const template = drawTemplate(row)
  if (row.version !== undefined) keptTemplate = { version: row.version, template }
  return template
}

export async function loadTemplateForm(executor: Pick<Db, "$queryRaw">): Promise<unknown> {
  const kept = keptForm
  const [row] = await executor.$queryRaw<FormRow[]>`select ${changedSince(kept?.version ?? null, Prisma.sql`formulario_plantilla::text`)} as form, ${VERSION} as version from plantilla_silabo limit 1`
  if (!row) return null
  if (kept !== null && row.version === kept.version) return kept.form
  const form: unknown = deepFreeze(JSON.parse(row.form ?? "null"))
  if (row.version !== undefined) keptForm = { version: row.version, form }
  return form
}

export function createTemplateStore(db: Db): TemplateStore {
  return { template: () => loadTemplate(db) }
}
