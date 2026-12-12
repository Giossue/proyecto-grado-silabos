// @vitest-environment node
import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

const css = readFileSync(path.join(__dirname, "globals.css"), "utf8")
const source = (file: string) => readFileSync(path.join(__dirname, "..", file), "utf8")

describe("la hoja de la librería de la UEB no cambia lo propio", () => {
  it("los títulos de la hoja del sílabo y de los editores conservan la letra del documento", () => {
    expect(css).toMatch(/:is\(\.template-sheet, \.free-text-content, \.ProseMirror\) :is\(h1, h2, h3, h4, h5, h6\) \{\s*font-family: inherit;/)
  })

  it("el texto sigue en Inter Variable y empieza al 115 %", () => {
    const root = css.slice(css.indexOf(":root {"), css.indexOf("}", css.indexOf(":root {")))
    expect(root).toContain("--ueb-font-sans: var(--font-sans);")
    expect(root).toContain("--font-scale: 1.15;")
  })

  it("las ruedas de carga siguen girando con movimiento reducido", () => {
    for (const file of ["components/ui/spinner.tsx", "components/ui/sonner.tsx", "components/domain/syllabus/SyllabusTeacherForm.tsx"]) {
      expect(source(file), file).toMatch(/data-slot="spinner"[^>]*animate-spin|animate-spin[^>]*data-slot="spinner"/)
    }
  })

  it("no quedan reglas propias del menú que la librería ya no marca", () => {
    expect(css).not.toContain('[data-active="true"]')
  })
})
