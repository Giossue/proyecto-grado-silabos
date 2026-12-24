// @vitest-environment node
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { Client } from "pg"
import { expect, it } from "vitest"
import { Prisma } from "../../generated/prisma/client"
import { INDEXED } from "./supportDocumentOutlineStore"

function connectionString(): string | null {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL
  try {
    return /^DATABASE_URL=(.*)$/m.exec(readFileSync(resolve(process.cwd(), "../../.env.local"), "utf8"))?.[1]?.replace(/^["']|["']$/g, "") ?? null
  } catch {
    return null
  }
}

it("a card counts only if it is for the current file and has its tables, so the older ones are built again", async (context) => {
  const url = connectionString()
  const client = url === null ? null : new Client({ connectionString: url, connectionTimeoutMillis: 2000 })
  if (client === null || !(await client.connect().then(() => true, () => false))) return context.skip()
  const { text, values } = Prisma.sql`select caso, ${INDEXED} as indexed from (values
      ('actual', 1, 1, '{"datos": [], "tablas": []}'::jsonb), ('anterior', 1, 1, '{"datos": []}'), ('de otro archivo', 1, 2, '{"datos": [], "tablas": []}'), ('sin ficha', 1, null, null)
    ) as documento(caso, archivo_id, indice_archivo_id, indice_documento)`
  const { rows } = await client.query(text, values).finally(() => client.end())
  expect(Object.fromEntries(rows.map(({ caso, indexed }) => [caso, indexed]))).toEqual({ actual: true, anterior: false, "de otro archivo": false, "sin ficha": false })
})
