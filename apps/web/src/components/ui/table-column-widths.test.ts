// @vitest-environment node
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const css = readFileSync(join("src", "app", "globals.css"), "utf8").replace(/\s+/g, " ")

describe("ancho de las columnas en las tablas de listas", () => {
  it("solo la casilla y las acciones se encogen a su contenido", () => {
    expect(css).toContain("table[data-slot='table'][data-cards='true'] > tbody > tr > td:is([data-card-role='select'], [data-card-role='actions']) { width: 1%; white-space: nowrap; }")
  })

  it("las demás columnas se reparten el ancho libre y los datos y títulos cortos no se parten", () => {
    expect(css).toContain("table[data-slot='table'][data-cards='true'] > tbody > tr > td:is([data-card-role='data'], [data-card-role='title']) { white-space: nowrap; }")
    expect(css).not.toContain("td[data-card-role]:not([data-card-role='title']) { width: 1%")
  })

  it("las de texto largo conservan un ancho cómodo y parten en líneas", () => {
    expect(css).toContain("td:is([data-card-role='data'], [data-card-role='title'])[data-card-wide='true'] { min-width: 16rem; white-space: normal; }")
  })
})
