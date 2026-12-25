// @vitest-environment node
import { describe, expect, it, vi } from "vitest"
import type { Db } from "../../prisma/db"
import { digestPendingOn, digestUnreadOn } from "./dailyDigestQueries"
import { digestSettingsOn } from "./dailyDigestRuntime"
import { currentNotice } from "./visibility"

const sqlOf = (parts: TemplateStringsArray, values: unknown[]): { sql: string; values: unknown[] } => {
  const flat: unknown[] = []
  const text = parts.reduce((all, part, index) => {
    if (index === 0) return part
    const value = values[index - 1] as { sql?: string; values?: unknown[] }
    if (value && typeof value.sql === "string") flat.push(...(value.values ?? []))
    else flat.push(value)
    return `${all}${value && typeof value.sql === "string" ? value.sql : "?"}${part}`
  }, "")
  return { sql: text, values: flat }
}

describe("what counts as pending", () => {
  it("only asks while the delivery date, extensions included, has not passed, for the three roles", async () => {
    const queries: { sql: string; values: unknown[] }[] = []
    const db = {
      $queryRaw: vi.fn(async (parts: TemplateStringsArray, ...values: unknown[]) => {
        const query = sqlOf(parts, values)
        queries.push(query)
        return query.sql.includes('as "careerId"') ? [{ id: "c", name: "C", email: "c@x", preferences: null, careerId: "00000000-0000-0000-0000-000000000000" }] : []
      }),
    }
    await digestPendingOn(db as unknown as Db, "2026-11-26")
    const withWork = queries.filter((query) => !query.sql.includes('as "careerId"'))
    expect(withWork).toHaveLength(3)
    for (const query of withWork) {
      expect(query.sql).toContain("fecha_entrega")
      expect(query.values).toContain("2026-11-26")
    }
  })
})

describe("pending work in the review order", () => {
  it("waits on coordination before the library, on the library only after coordination approved, and on the teacher's signature last", async () => {
    const queries: string[] = []
    const db = {
      $queryRaw: vi.fn(async (parts: TemplateStringsArray, ...values: unknown[]) => {
        const query = sqlOf(parts, values).sql.replace(/\s+/g, " ")
        queries.push(query)
        return query.includes('as "careerId"') ? [{ id: "c", name: "C", email: "c@x", preferences: null, careerId: "00000000-0000-0000-0000-000000000000" }] : []
      }),
    }
    await digestPendingOn(db as unknown as Db, "2026-11-26")
    const [teachers] = queries
    const coordination = queries.find((query) => query.startsWith("select count(*)::int as total from silabos"))!
    const library = queries.find((query) => query.includes("'bibliotecario'"))!
    expect(teachers).toMatch(/join aprobaciones_silabo on aprobaciones_silabo\.revision_silabo_id = revision\.revision_silabo_id join envios_biblioteca envio on envio\.revision_silabo_id = revision\.revision_silabo_id and envio\.verificado_en is not null/)
    expect(coordination).toContain("not exists (select 1 from aprobaciones_silabo")
    expect(coordination).not.toContain("envios_biblioteca")
    expect(library).toContain("exists (select 1 from aprobaciones_silabo as aprobacion_envio where aprobacion_envio.revision_silabo_id = revision.revision_silabo_id)")
  })
})

describe("unread notices for the summary", () => {
  it("counts what the bell shows as unread since the given moment, for teachers, coordinators and librarians", async () => {
    const queries: { sql: string; values: unknown[] }[] = []
    const db = {
      $queryRaw: vi.fn(async (parts: TemplateStringsArray, ...values: unknown[]) => {
        queries.push(sqlOf(parts, values))
        return [{ id: "u", name: "Ana", email: "ana@x", preferences: '{"resumen_diario":false}', roles: ["docente"], notices: "3" }]
      }),
    }
    expect(await digestUnreadOn(db as unknown as Db, 1_800_000_000)).toEqual([
      { person: { id: "u", name: "Ana", email: "ana@x", preferences: { resumen_diario: false } }, roles: ["docente"], notices: 3 },
    ])
    const [query] = queries
    expect(query!.values).toContain(1_800_000_000)
    expect(query!.sql).toContain("notificaciones.leido_en is null")
    expect(query!.sql).toContain("in ('docente', 'coordinador', 'bibliotecario')")
    expect(query!.sql).toContain(currentNotice("notificaciones").sql)
  })
})

describe("summary settings", () => {
  it("does not fall back to the defaults when the saved ones cannot be read", async () => {
    const db = { $queryRaw: async () => Promise.reject(new Error("sin base")) }
    await expect(digestSettingsOn(db as unknown as Db, {})()).rejects.toThrow("sin base")
  })

  it("prefers the saved hour and switch over the defaults", async () => {
    const db = { $queryRaw: async () => [{ clave_ajuste: "notifications.emails", valor_ajuste: false }, { clave_ajuste: "notifications.digest_time", valor_ajuste: "14:30" }] }
    expect(await digestSettingsOn(db as unknown as Db, {})()).toEqual({ enabled: false, time: "14:30" })
    expect(await digestSettingsOn({ $queryRaw: async () => [] } as unknown as Db, {})()).toEqual({ enabled: true, time: "08:00" })
  })
})
