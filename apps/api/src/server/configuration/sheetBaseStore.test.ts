// @vitest-environment node
import { afterAll, beforeEach, describe, expect, it } from "vitest"
import { clearPrefix, testRedis, testRedisUrl } from "../redis/testing"
import { openedGrids, redisSheetBaseStore, SHEET_BASE_SECONDS } from "./sheetBaseStore"

const PREFIX = "hoja-test:"
const SHEET = "6f1c2b3a-4d5e-4f60-8a7b-9c0d1e2f3a4b"
const TEMPLATE = "01a1c5ba-10b4-7129-925f-c28a94893301"
const GRID = { type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", attrs: { textAlign: "center" }, content: [] }] }] }

describe.skipIf(testRedisUrl() === null)("the alignment a Word sheet was opened with", () => {
  const redis = testRedis()
  const sheets = redisSheetBaseStore(() => redis, PREFIX)

  beforeEach(() => clearPrefix(redis, PREFIX))
  afterAll(async () => {
    await clearPrefix(redis, PREFIX)
    await redis.quit()
  })

  it("is kept for 12 hours under the key of the document, with the template it belongs to", async () => {
    await sheets.put(SHEET, { plantilla: TEMPLATE, cuadriculas: { unidades: GRID } })

    expect(await sheets.get(SHEET)).toEqual({ plantilla: TEMPLATE, cuadriculas: { unidades: GRID } })
    expect(await redis.ttl(`${PREFIX}plantilla:hoja:${SHEET}`)).toBeGreaterThan(SHEET_BASE_SECONDS - 5)
    expect(await openedGrids(sheets, SHEET, TEMPLATE)).toEqual({ unidades: GRID })
  })

  it("is nothing for another template, another key, a key that is not one, or what is not a base", async () => {
    await sheets.put(SHEET, { plantilla: TEMPLATE, cuadriculas: { unidades: GRID } })
    await redis.set(`${PREFIX}plantilla:hoja:${TEMPLATE}`, JSON.stringify({ plantilla: TEMPLATE, cuadriculas: { unidades: "no" } }))

    expect(await openedGrids(sheets, SHEET, SHEET)).toBeNull()
    expect(await openedGrids(sheets, TEMPLATE, TEMPLATE)).toBeNull()
    expect(await openedGrids(sheets, "*", TEMPLATE)).toBeNull()
    expect(await openedGrids(sheets, undefined, TEMPLATE)).toBeNull()
  })
})

describe("without Redis", () => {
  it("reads no base instead of failing", async () => {
    const down = { put: async () => Promise.reject(new Error("caído")), get: async () => Promise.reject(new Error("caído")) }

    expect(await openedGrids(down, SHEET, TEMPLATE)).toBeNull()
  })
})
