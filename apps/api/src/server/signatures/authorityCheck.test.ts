// @vitest-environment node
import { readFileSync } from "node:fs"
import JSZip from "jszip"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { authorityOverview, automaticCheckEnabled, checkAuthorities, checkIsDue, differenceMessage, type AuthorityCheckDeps, type StoredCheck } from "./authorityCheck"
import { authoritiesIn, differenceBetween, entitiesOf, officialAuthorities } from "./authorityList"
import { ECUADOR_AUTHORITIES } from "./cmsVerifier"

const NOW = Date.UTC(2026, 11, 26) / 1000
const PEM = readFileSync(ECUADOR_AUTHORITIES, "latin1")
const own = authoritiesIn(PEM)
const blocks = PEM.match(/-----BEGIN CERTIFICATE-----[^-]*-----END CERTIFICATE-----/g)!

async function archive(pems: string[]): Promise<Uint8Array> {
  const zip = new JSZip()
  pems.forEach((pem, index) => {
    const lines = pem.trim().split(/\r?\n/).map((line) => `        stringBuilder.append("${line}\\n");`)
    zip.file(`libreria-master/src/main/java/ec/gob/certificate/ec/entidad/cert/CaCert${index}.java`, `package x;\n/** "nota" */\nclass C {\n${lines.join("\n")}\n}`)
  })
  zip.file("libreria-master/README.adoc", "x")
  return zip.generateAsync({ type: "uint8array" })
}

let stored: StoredCheck | null
let notices: [string, string][]
const deps = (pems: string[] | Error): AuthorityCheckDeps => ({
  now: () => NOW,
  own: async () => own,
  download: async () => {
    if (pems instanceof Error) throw pems
    return archive(pems)
  },
  stored: async () => stored,
  save: async (check) => void (stored = check),
  notify: async (key, message) => void notices.push([key, message]),
})

beforeEach(() => {
  stored = null
  notices = []
  vi.spyOn(console, "warn").mockImplementation(() => undefined)
})

describe("the list the system accepts", () => {
  it("holds only authorities, grouped in the 16 entities of Ecuador", () => {
    expect(own).toHaveLength(blocks.length)
    const entities = entitiesOf(own, NOW)
    expect(entities).toHaveLength(16)
    expect(entities.map(({ name }) => name)).toEqual(expect.arrayContaining(["Registro Civil", "Security Data", "Banco Central del Ecuador"]))
    expect(entitiesOf(own, entities[0].valid_to - 86_400).find(({ name }) => name === entities[0].name)?.state).toBe("por_vencer")
    expect(entitiesOf(own, entities[0].valid_to).find(({ name }) => name === entities[0].name)?.state).toBe("vencida")
  })
})

describe("the comparison with the official list", () => {
  it("reads the certificates written inside the official code", async () => {
    const official = await officialAuthorities(await archive(blocks))
    expect(differenceBetween(own, official, NOW)).toEqual({ missing: [], withdrawn: [] })
  })

  it("stores a matching check without notifying", async () => {
    expect(await checkAuthorities(deps(blocks))).toBe(true)
    expect(notices).toEqual([])
    expect(await authorityOverview(deps(blocks))).toMatchObject({ checked_at: "2026-12-26T00:00:00.000Z", failed_at: null, missing: [], withdrawn: [] })
  })

  it("notifies what is missing and what was withdrawn, with the same key each time", async () => {
    const valid = blocks.filter((block) => authoritiesIn(block)[0].validTo > NOW)
    const short = { ...deps(blocks), own: async () => authoritiesIn(valid.slice(2).join("\n")) }
    await checkAuthorities(short)
    await checkAuthorities(short)
    expect(notices[0][1]).toBe("La lista de entidades de firma ya no coincide con la oficial: faltan 2 certificados.")
    expect(notices[1][0]).toBe(notices[0][0])
    await checkAuthorities(deps(blocks.filter((block) => block !== valid[0])))
    expect(notices[2][1]).toContain("sobra 1 certificado")
    expect((await authorityOverview(deps(blocks))).withdrawn).toHaveLength(1)
    expect(differenceMessage({ missing: own.slice(0, 1), withdrawn: own.slice(1, 3) })).toContain("falta 1 certificado y sobran 2 certificados.")
  })

  it("keeps the last result and does not notify when the source fails or changes its format", async () => {
    await checkAuthorities(deps(blocks))
    for (const source of [new Error("sin red"), blocks.slice(0, 3)]) {
      stored = { ...stored!, attemptedAt: NOW - 10, checkedAt: NOW - 10 }
      expect(await checkAuthorities(deps(source))).toBe(false)
      expect(await authorityOverview(deps(blocks))).toMatchObject({ checked_at: "2026-12-25T23:59:50.000Z", failed_at: "2026-12-26T00:00:00.000Z", missing: [], withdrawn: [] })
    }
    expect(notices).toEqual([])
  })
})

describe("when it runs by itself", () => {
  it("runs weekly, or the next day after a failure, only in production", () => {
    const day = 86_400
    expect(checkIsDue(null, NOW)).toBe(true)
    expect(checkIsDue({ attemptedAt: NOW - 6 * day, checkedAt: NOW - 6 * day, official: [] }, NOW)).toBe(false)
    expect(checkIsDue({ attemptedAt: NOW - 7 * day, checkedAt: NOW - 7 * day, official: [] }, NOW)).toBe(true)
    expect(checkIsDue({ attemptedAt: NOW - day, checkedAt: null, official: [] }, NOW)).toBe(true)
    expect([automaticCheckEnabled({}), automaticCheckEnabled({ APP_ENV: "local" }), automaticCheckEnabled({ SIGNATURE_AUTHORITIES_CHECK: "off" })]).toEqual([true, false, false])
  })
})
