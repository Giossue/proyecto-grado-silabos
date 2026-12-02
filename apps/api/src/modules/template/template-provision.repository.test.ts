// @vitest-environment node
import { randomUUID } from "node:crypto"
import { describe, expect, it } from "vitest"
import type { Db } from "../../prisma/db"
import { allowedAiKeysOn, saveAiPermissionOn } from "../../server/ai/readPermissionStore"
import { initialAiReadableKeys } from "../../server/ai/readableFields"
import { officialDefinition, officialSections } from "../../server/configuration/officialTemplate"
import { phpJsonDecode, type PhpRecord } from "../../server/configuration/phpValues"
import { templateExport } from "../../server/configuration/templateReads"
import { trustedDefinition } from "../../server/configuration/templateRuntime"
import { buildStructure } from "../../server/configuration/templateProvisioner"
import { provisionOfficialTemplate } from "../../server/setup/seeding"
import { provisionTxOn } from "./template-provision.repository"

type Statement = { sql: string; values: unknown[] }

function recordingDb(rows: { key: string }[] = [], answers: Record<string, unknown[]> = {}) {
  const permissionStatements: Statement[] = []
  const statements: Statement[] = []
  const nothing = async () => ({ count: 0 })
  const model = { findMany: async () => [], findFirst: async () => null, create: nothing, updateMany: nothing, deleteMany: nothing }
  const record = (strings: TemplateStringsArray, values: unknown[]) => {
    const sql = strings.join("?").replace(/\s+/g, " ").trim()
    statements.push({ sql, values })
    if (sql.includes("lectura_ia_permitida")) permissionStatements.push({ sql, values })
    return sql
  }
  const db = {
    campos_plantilla: model,
    definiciones_campo: model,
    secciones_plantilla: model,
    $queryRaw: async (strings: TemplateStringsArray, ...values: unknown[]) => {
      const sql = record(strings, values)
      return sql.includes("lectura_ia_permitida") ? rows : (Object.entries(answers).find(([start]) => sql.startsWith(start))?.[1] ?? [])
    },
    $executeRaw: async (strings: TemplateStringsArray, ...values: unknown[]) => (record(strings, values), 1),
  }
  return { db: db as unknown as Db, permissionStatements, statements }
}

const initial = initialAiReadableKeys(officialSections(), officialDefinition())
const ALLOW =
  "update campos_plantilla set lectura_ia_permitida = true where plantilla_id = ?::uuid and vigente_en_plantilla and clave_campo_plantilla = any(?::text[])"
const READ = "select clave_campo_plantilla as key from campos_plantilla where plantilla_id = ?::uuid and vigente_en_plantilla and lectura_ia_permitida"

describe("AI read permission stored on the template field", () => {
  it("applies the initial values when the seed script creates the official template for the first time", async () => {
    const { db, permissionStatements } = recordingDb()

    const templateId = await provisionOfficialTemplate(provisionTxOn(db))

    expect(permissionStatements).toEqual([{ sql: ALLOW, values: [templateId, initial] }])
    expect(initial).toContain("bibliografia")
    expect(initial).not.toContain("asignatura")
  })

  it("turns nothing on when it rebuilds the structure of a template that already existed", async () => {
    const { db, permissionStatements } = recordingDb()

    await buildStructure(provisionTxOn(db), { newBlockId: randomUUID, newFieldId: randomUUID }, randomUUID(), officialSections(), officialDefinition())

    expect(permissionStatements).toEqual([])
  })

  it("reads the permission only from the fields that are still in the template", async () => {
    const templateId = randomUUID()
    const { db, permissionStatements } = recordingDb([{ key: "descripcion" }, { key: "unidades" }])

    expect(await allowedAiKeysOn(db, templateId)).toEqual(new Set(["descripcion", "unidades"]))
    expect(await provisionTxOn(db).aiReadableKeys(templateId)).toEqual(new Set(["descripcion", "unidades"]))

    expect(permissionStatements).toEqual([
      { sql: READ, values: [templateId] },
      { sql: READ, values: [templateId] },
    ])
  })

  it("changes only the permission column of the live field", async () => {
    const templateId = randomUUID()
    const { db, permissionStatements } = recordingDb()

    await saveAiPermissionOn(db, templateId, "descripcion", false)

    expect(permissionStatements).toEqual([
      {
        sql: "update campos_plantilla set lectura_ia_permitida = ? where plantilla_id = ?::uuid and vigente_en_plantilla and clave_campo_plantilla = ?",
        values: [false, templateId, "descripcion"],
      },
    ])
  })
})

describe("definition stored in the order it came in", () => {
  const SAVE = "update plantilla_silabo set definicion_plantilla = ?::json where plantilla_id = ?::uuid"
  const definition = officialDefinition()
  const keysIn = (text: string, path: string[]) => Object.keys(path.reduce<PhpRecord>((node, key) => node[key] as PhpRecord, JSON.parse(text) as PhpRecord))
  const exportedFrom = (text: string) => {
    const read = trustedDefinition(phpJsonDecode(text) as PhpRecord)
    return templateExport(new Request("http://localhost:3000/"), { id: "t", modifiedAt: null, definition: read, sections: [] }, read) as PhpRecord
  }

  it("saves the definition as json text, never through jsonb, and keeps the column order on read-back and export", async () => {
    const templateId = randomUUID()
    const { db, statements } = recordingDb()

    await provisionTxOn(db).saveDefinition(templateId, definition)

    expect(statements).toEqual([{ sql: SAVE, values: [expect.any(String), templateId] }])
    const text = statements[0].values[0] as string
    expect(keysIn(text, ["blocks", "contribucion_perfil", "value", "filas", "items", "properties"])).toEqual(["resultado", "nivel", "perfil"])
    const exported = exportedFrom(text)
    expect(keysIn(JSON.stringify(exported), ["tablas", "contribucion_perfil", "campos", "filas", "campos"])).toEqual(["resultado", "nivel", "perfil"])
    expect(keysIn(JSON.stringify(exported), ["tablas", "unidades", "campos", "unidades", "campos", "semanas", "campos"]).slice(0, 2)).toEqual(["contenidos", "semana"])
  })

  it("creates the template with its definition as json text too", async () => {
    const { db, statements } = recordingDb()

    await provisionTxOn(db).insertTemplate("t", definition)

    expect(statements[0].sql).toBe("insert into plantilla_silabo (plantilla_id, definicion_plantilla) values (?::uuid, ?::json)")
  })

  it("rewrites only the definition text and puts back the modification date it had", async () => {
    const { db, statements } = recordingDb([], { "select plantilla_modificada_en::text": [{ modified: "2026-12-01 13:03:30.501639+00" }] })

    await provisionTxOn(db).rewriteDefinitionText("t", definition)

    expect(statements.map((statement) => statement.sql)).toEqual([
      "select plantilla_modificada_en::text as modified from plantilla_silabo where plantilla_id = ?::uuid",
      SAVE,
      "update plantilla_silabo set plantilla_modificada_en = ?::timestamptz where plantilla_id = ?::uuid",
    ])
    expect(statements[2].values).toEqual(["2026-12-01 13:03:30.501639+00", "t"])
  })
})

