// @vitest-environment node
import { describe, expect, it } from "vitest"
import { institutionalAccess } from "./keycloakAccess"

const USER = "01a1c5bc-1111-7000-8000-000000000001"

function database(found: boolean) {
  const statements: { sql: string; values: unknown[] }[] = []
  const tx = {
    $executeRaw: async (query: { sql: string; values: unknown[] }) => {
      statements.push({ sql: query.sql, values: query.values })
      return 1
    },
    $queryRaw: async () => (found ? [{ usuario_id: USER }] : []),
  }
  return { statements, db: { $transaction: async (work: (client: typeof tx) => Promise<unknown>) => work(tx) } as never }
}

const staff = ["/D_Titulares"]
const saved = (statements: { sql: string; values: unknown[] }[]) => statements.filter((statement) => statement.sql.includes("cedula_usuario"))

describe("institutionalAccess", () => {
  it("guarda el uid de Keycloak como cédula de la cuenta al entrar", async () => {
    const { db, statements } = database(true)

    expect(await institutionalAccess(db).authorizedUserId({ email: "ana@ueb.edu.ec", name: "Ana", idNumber: " 0102030400 ", groups: staff })).toBe(USER)
    expect(saved(statements)).toHaveLength(1)
    expect(saved(statements)[0]!.values).toContain("0102030400")
  })

  it.each([null, undefined, "", "abc", "12345", "01020304001"])("no guarda nada cuando el uid es %j", async (idNumber) => {
    const { db, statements } = database(true)

    expect(await institutionalAccess(db).authorizedUserId({ email: "ana@ueb.edu.ec", name: "Ana", idNumber, groups: staff })).toBe(USER)
    expect(saved(statements)).toHaveLength(0)
  })

  it("no deja entrar ni guarda la cédula de quien no es personal de la UEB", async () => {
    const { db, statements } = database(true)

    expect(await institutionalAccess(db).authorizedUserId({ email: "ana@ueb.edu.ec", name: "Ana", idNumber: "0102030400", groups: ["/E_Pregrado"] })).toBeNull()
    expect(statements).toHaveLength(0)
  })

  it("no guarda la cédula de una cuenta desactivada", async () => {
    const { db, statements } = database(false)

    expect(await institutionalAccess(db).authorizedUserId({ email: "ana@ueb.edu.ec", name: "Ana", idNumber: "0102030400", groups: staff })).toBeNull()
    expect(saved(statements)).toHaveLength(0)
  })
})
