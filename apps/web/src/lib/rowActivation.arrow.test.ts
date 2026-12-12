// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const css = readFileSync(join("src", "app", "globals.css"), "utf8").replace(/\s+/g, " ")

describe("filas que se pueden pulsar", () => {
  it("no llevan flecha al final: se nota que se abren porque su enlace se subraya al pasar el cursor", () => {
    expect(css).not.toMatch(/tr\.cursor-pointer[^{]*::after/)
    expect(css).not.toContain("data-row-arrow")
  })

  it("cada tabla o tarjeta que abre algo al pulsarla la marca con clickableRowClass o clickableCardClass, que traen cursor-pointer", () => {
    const sources = readdirSync("src", { recursive: true, encoding: "utf8" })
      .filter((path) => path.endsWith(".tsx") && !path.includes(".test."))
      .map((path) => ({ path, source: readFileSync(join("src", path), "utf8") }))
      .filter(({ source }) => source.includes("activateRow("))

    expect(sources.length).toBeGreaterThan(10)
    expect(sources.filter(({ source }) => !source.includes("clickableRowClass") && !source.includes("clickableCardClass")).map(({ path }) => path)).toEqual([])
  })
})
