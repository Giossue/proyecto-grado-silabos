import { describe, expect, it } from "vitest"
import { createTemplateOn } from "../../modules/template/template-provision.repository"
import type { Db } from "../../prisma/db"
import { officialDefinition } from "../configuration/officialTemplate"
import { seedOptions } from "./seeding"

describe("seedOptions", () => {
  it("requires the administrator email and password", () => {
    expect(() => seedOptions({})).toThrow("Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD to seed the administrator")
    expect(() => seedOptions({ SEED_ADMIN_EMAIL: "admin@example.test" })).toThrow("SEED_ADMIN_PASSWORD")
    expect(() => seedOptions({ SEED_ADMIN_EMAIL: " ", SEED_ADMIN_PASSWORD: "secret" })).toThrow("SEED_ADMIN_EMAIL")
  })

  it("normalizes the email and applies the defaults", () => {
    expect(seedOptions({ SEED_ADMIN_EMAIL: " Admin@Example.TEST ", SEED_ADMIN_PASSWORD: "secret" })).toEqual({
      adminName: "Administrador",
      adminEmail: "admin@example.test",
      adminPassword: "secret",
      bcryptRounds: 12,
    })
    expect(seedOptions({ SEED_ADMIN_EMAIL: "a@example.test", SEED_ADMIN_PASSWORD: "x", SEED_ADMIN_NAME: "Soporte", BCRYPT_ROUNDS: "10" })).toMatchObject({ adminName: "Soporte", bcryptRounds: 10 })
  })
})

describe("createTemplateOn", () => {
  const database = (templates: string[]) => {
    const written: string[] = []
    const db = {
      $queryRaw: async () => templates.map((id) => ({ id })),
      $executeRaw: async (parts: TemplateStringsArray, ...values: unknown[]) => written.push([parts.join("?"), ...values].join("|")),
    }
    return { db: db as unknown as Db, written }
  }

  it("creates the template empty, with the official definition", async () => {
    const { db, written } = database([])
    expect(await createTemplateOn(db, "t1", officialDefinition())).toBe(true)
    expect(written).toHaveLength(1)
    expect(written[0]).toContain("insert into plantilla_silabo")
    expect(written[0]).toContain("PROGRAMA DE ASIGNATURA")
  })

  it("does nothing when a template already exists", async () => {
    const { db, written } = database(["t0"])
    expect(await createTemplateOn(db, "t1", officialDefinition())).toBe(false)
    expect(written).toEqual([])
  })
})
