// @vitest-environment node
import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

const css = readFileSync(path.join(__dirname, "../components/domain/configuration/TemplateFormGrid.css"), "utf8")

describe("celda elegida en el editor de tablas", () => {
  it("su recuadro tapa la línea gris de la tabla, sin verse doble", () => {
    expect(css).toMatch(/\.template-grid\[data-touched\] \.grid-cell--chosen::before \{[^}]*inset: -1px;[^}]*border: 2px solid var\(--primary\);/)
    expect(css).not.toMatch(/\.grid-cell--chosen \{[^}]*outline/)
  })
})

describe("tablas en el formulario del docente", () => {
  const global = readFileSync(path.join(__dirname, "globals.css"), "utf8")

  it("las celdas van a la izquierda salvo las que traen su alineación de la plantilla", () => {
    expect(global).toMatch(/\.teacher-form :is\(td, th\):not\(:where\(\[data-response-table\] \*\)\):not\(\[style\*="text-align"\]\) \{\s*text-align: start !important;/)
    const start = global.indexOf(".teacher-form :is(td, th):not(:where([data-response-table] *)) {")
    const shared = global.slice(start, global.indexOf("}", start))
    expect(shared).not.toContain("text-align")
  })
})
