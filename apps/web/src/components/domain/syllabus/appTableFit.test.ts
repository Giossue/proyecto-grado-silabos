// @vitest-environment node
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const css = readFileSync(join("src", "components", "domain", "syllabus", "FreeTextContent.css"), "utf8").replace(/\s+/g, " ")

describe("tablas de la web dentro de un contenido del sílabo", () => {
  it("en espacios angostos parten también las palabras largas antes que mostrar una barra", () => {
    expect(css).toContain('.free-text-content:has([data-slot="table"]) { container-type: inline-size; } @container (max-width: 42rem) { .free-text-content [data-slot="table"] :is(th, td) { overflow-wrap: anywhere; } }')
  })

  it("parten el texto en líneas para caber sin desplazamiento horizontal", () => {
    expect(css).toContain('@media (min-width: 40rem) { .free-text-content [data-slot="table"] :is(th, td) { min-width: 0; padding-inline: 0.625rem; white-space: normal; overflow-wrap: normal; } }')
  })
})
