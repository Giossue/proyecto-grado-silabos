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
