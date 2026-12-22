// @vitest-environment node
import { describe, expect, it } from "vitest"
import type { Db } from "../../prisma/db"
import { DEFAULT_INSTRUCTIONS } from "@silabos/shared/lib/assistantInstructions"
import { assistantChoiceOn, assistantInstructionsOn, teacherAssistantEnabledOn, trustedSitesOn } from "./systemSettings"

function dbWith(rows: [string, unknown][]) {
  const queries: string[] = []
  const db = {
    $queryRaw: async (strings: TemplateStringsArray) => {
      queries.push(strings.join("?"))
      return rows.map(([clave_ajuste, valor_ajuste]) => ({ clave_ajuste, valor_ajuste }))
    },
  }
  return { db: db as unknown as Db, queries }
}

describe("teacherAssistantEnabledOn", () => {
  it("is off until Administration turns it on, whatever the AI provider settings say", async () => {
    const { db, queries } = dbWith([["ai.driver", "deepseek"], ["notifications.emails", true]])

    expect(await teacherAssistantEnabledOn(db)).toBe(false)
    expect(queries).toEqual(["select clave_ajuste, valor_ajuste from ajustes_sistema"])
  })

  it("reads the switch saved in the database on every call", async () => {
    expect(await teacherAssistantEnabledOn(dbWith([["teacher_assistant.enabled", true]]).db)).toBe(true)
    for (const value of [false, "1", "true", 1, null]) expect(await teacherAssistantEnabledOn(dbWith([["teacher_assistant.enabled", value]]).db), String(value)).toBe(false)
  })

  it("stays off when the settings cannot be read", async () => {
    const db = { $queryRaw: async () => Promise.reject(new Error("sin base")) } as unknown as Db

    expect(await teacherAssistantEnabledOn(db)).toBe(false)
  })
})

describe("trustedSitesOn", () => {
  it("is empty until Administration saves a list", async () => {
    expect(await trustedSitesOn(dbWith([["teacher_assistant.enabled", true]]).db)).toEqual([])
  })

  it("reads the saved pages, keeping only valid domains", async () => {
    expect(await trustedSitesOn(dbWith([["teacher_assistant.trusted_sites", ["scielo.org", "repositorio.ueb.edu.ec"]]]).db)).toEqual(["scielo.org", "repositorio.ueb.edu.ec"])
    expect(await trustedSitesOn(dbWith([["teacher_assistant.trusted_sites", ["localhost", "SciELO.org", 5]]]).db)).toEqual(["scielo.org"])
  })

  it("is empty when the saved value is not a list or the settings cannot be read", async () => {
    for (const value of ["scielo.org", null, { sitio: 1 }, true]) expect(await trustedSitesOn(dbWith([["teacher_assistant.trusted_sites", value]]).db), JSON.stringify(value)).toEqual([])
    expect(await trustedSitesOn({ $queryRaw: async () => Promise.reject(new Error("sin base")) } as unknown as Db)).toEqual([])
  })
})

describe("assistantChoiceOn", () => {
  it("is the AI, the model and the reasoning Administration chose, or the tested ones until it chooses", async () => {
    expect(await assistantChoiceOn(dbWith([["teacher_assistant.provider", "gemini"], ["teacher_assistant.model", "gemini-4-neon"], ["teacher_assistant.reasoning", "high"]]).db)).toEqual({ provider: "gemini", model: "gemini-4-neon", reasoning: "high" })
    expect(await assistantChoiceOn(dbWith([["teacher_assistant.provider", "gemini"]]).db)).toEqual({ provider: "gemini", model: "gemini-helium", reasoning: "low" })
    expect(await assistantChoiceOn(dbWith([]).db)).toEqual({ provider: "deepseek", model: "deepseek-v4-pro", reasoning: "high" })
    expect(await assistantChoiceOn({ $queryRaw: async () => Promise.reject(new Error("sin base")) } as unknown as Db)).toEqual({ provider: "deepseek", model: "deepseek-v4-pro", reasoning: "high" })
  })
})

describe("assistantInstructionsOn", () => {
  it("reads what Administration changed on every call, and the original text in the rest", async () => {
    expect(await assistantInstructionsOn(dbWith([["teacher_assistant.instructions", { rol: "Eres un tutor." }]]).db)).toEqual({ ...DEFAULT_INSTRUCTIONS, rol: "Eres un tutor." })
    expect(await assistantInstructionsOn(dbWith([]).db)).toEqual(DEFAULT_INSTRUCTIONS)
    expect(await assistantInstructionsOn({ $queryRaw: async () => Promise.reject(new Error("sin base")) } as unknown as Db)).toEqual(DEFAULT_INSTRUCTIONS)
  })
})
