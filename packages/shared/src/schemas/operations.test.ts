// @vitest-environment node
import { describe, expect, it } from "vitest"
import { schemaErrors } from "./issues"
import { screenHelpSchema, systemSettingsSchema, trustedSiteHost, trustedSitesFrom } from "./operations"

describe("trustedSiteHost", () => {
  it("keeps only the lowercase host of a domain or a pasted address, without www", () => {
    expect(trustedSiteHost("scielo.org")).toBe("scielo.org")
    expect(trustedSiteHost("  HTTPS://www.SciELO.org:443/revistas?q=1#inicio ")).toBe("scielo.org")
    expect(trustedSiteHost("repositorio.ueb.edu.ec/handle/123")).toBe("repositorio.ueb.edu.ec")
    expect(trustedSiteHost("http://user@redalyc.org.")).toBe("redalyc.org")
  })

  it("refuses what is not a real domain", () => {
    for (const entry of ["", "   ", "scielo", "localhost", "http://localhost:3000", "app.localhost", "192.168.1.10", "https://10.0.0.1/x", "[::1]", "no es una página", "scielo.123", "-scielo.org", 5, null]) {
      expect(trustedSiteHost(entry), String(entry)).toBeNull()
    }
  })
})

describe("trustedSitesFrom", () => {
  it("normalizes a list, drops invalid entries and duplicates and keeps the order", () => {
    expect(trustedSitesFrom(["https://www.scielo.org/x", "redalyc.org", "SCIELO.org", "mala", 7, null])).toEqual(["scielo.org", "redalyc.org"])
    expect(trustedSitesFrom({ 0: "redalyc.org", 1: "scielo.org" })).toEqual(["redalyc.org", "scielo.org"])
  })

  it("reads anything that is not a list as an empty list and keeps at most 30 pages", () => {
    for (const value of [undefined, null, "scielo.org", true, 3]) expect(trustedSitesFrom(value)).toEqual([])
    expect(trustedSitesFrom(Array.from({ length: 35 }, (_, index) => `sitio${index}.org`))).toHaveLength(30)
  })
})

describe("systemSettingsSchema", () => {
  it("still saves the teacher assistant switch alone", async () => {
    expect(await schemaErrors(systemSettingsSchema("asistente-docente", {}, false), { enabled: true })).toEqual({})
    expect(await schemaErrors(systemSettingsSchema("asistente-docente", {}, false), {})).toEqual({ enabled: ["El campo asistente del docente es obligatorio."] })
  })

  it("accepts a list of trusted pages, empty included", async () => {
    const schema = systemSettingsSchema("asistente-docente", {}, false)
    expect(await schemaErrors(schema, { enabled: false, trusted_sites: {} })).toEqual({})
    expect(await schemaErrors(schema, { enabled: true, trusted_sites: { 0: "https://www.scielo.org/x", 1: "redalyc.org" } })).toEqual({})
    expect(await schemaErrors(schema, { enabled: true, trusted_sites: ["scielo.org"] })).toEqual({})
  })

  it("names the position of each page that is not a valid address", async () => {
    expect(await schemaErrors(systemSettingsSchema("asistente-docente", {}, false), { enabled: true, trusted_sites: { 0: "scielo.org", 1: "localhost", 2: "192.168.1.10", 3: null } })).toEqual({
      trusted_sites: [
        "La página 2 no es una dirección válida (ejemplo: scielo.org).",
        "La página 3 no es una dirección válida (ejemplo: scielo.org).",
        "La página 4 no es una dirección válida (ejemplo: scielo.org).",
      ],
    })
    expect(await schemaErrors(systemSettingsSchema("asistente-docente", {}, false), { enabled: true, trusted_sites: "scielo.org" })).toEqual({
      trusted_sites: ["El campo páginas confiables debe ser una lista."],
    })
  })

  it("accepts at most 30 different pages", async () => {
    const schema = systemSettingsSchema("asistente-docente", {}, false)
    const pages = Array.from({ length: 31 }, (_, index) => `sitio${index}.org`)
    expect(await schemaErrors(schema, { enabled: true, trusted_sites: pages })).toEqual({ trusted_sites: ["Puede guardar hasta 30 páginas."] })
    expect(await schemaErrors(schema, { enabled: true, trusted_sites: [...pages.slice(0, 30), "www.sitio0.org"] })).toEqual({})
  })


  it("keeps asking for the current password for any section it does not know, such as the removed AI one", async () => {
    expect(await schemaErrors(systemSettingsSchema("ia", { driver: "disabled" }, false), { current_password: "x", driver: "disabled" })).toEqual({
      current_password: ["La contraseña actual no es correcta."],
    })
  })

  it("requires the Koha address only for Koha and checks the current password", async () => {
    expect(await schemaErrors(systemSettingsSchema("biblioteca", { driver: "koha" }, false), { current_password: "x", driver: "koha", base_url: "ftp://x" })).toEqual({
      current_password: ["La contraseña actual no es correcta."],
      base_url: ["El campo base url debe ser una URL válida."],
    })
    for (const base_url of ["https://u:p@koha.test", "https://koha.test/?a=1", "https://koha.test/#x"])
      expect(await schemaErrors(systemSettingsSchema("biblioteca", { driver: "koha" }, true), { current_password: "x", driver: "koha", base_url })).toHaveProperty("base_url")
    expect(await schemaErrors(systemSettingsSchema("biblioteca", { driver: "koha" }, true), { driver: "koha" })).toEqual({
      current_password: ["Escriba su contraseña actual para guardar."],
      base_url: ["Escriba la dirección del catálogo Koha."],
    })
  })

  it("checks the digest time format", async () => {
    expect(await schemaErrors(systemSettingsSchema("notificaciones", {}, true), { emails: true, digest_time: "25:00" })).toEqual({ digest_time: ["La hora debe tener el formato HH:MM."] })
  })
})

describe("screenHelpSchema", () => {
  it("accepts only screen paths", async () => {
    expect(await schemaErrors(screenHelpSchema, { screen: "inicio" })).toEqual({ screen: ["El formato del campo pantalla no es válido."] })
    expect(await schemaErrors(screenHelpSchema, { screen: "/docente/silabos" })).toEqual({})
  })
})
