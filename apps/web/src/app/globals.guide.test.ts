// @vitest-environment node
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

const css = readFileSync(path.join(__dirname, "globals.css"), "utf8")

describe("tipografía y formas de la guía de la UEB", () => {
  it("sirve Argentum Sans desde el proyecto, con su licencia", () => {
    const sources = [...css.matchAll(/url\('(\.\.\/assets\/fonts\/argentum-sans\/[^']+)'\)/g)].map((match) => match[1]!)
    expect(sources).toHaveLength(4)
    for (const source of sources) expect(existsSync(path.join(__dirname, source)), source).toBe(true)
    expect(existsSync(path.join(__dirname, "../assets/fonts/argentum-sans/OFL.txt"))).toBe(true)
    expect(css).toContain("--ueb-font-heading: 'Argentum Sans'")
  })

  it("usa la letra de títulos fuera del documento del sílabo y del editor", () => {
    expect(css).toMatch(/:where\(h1, h2, h3, h4, h5, h6\):not\(:where\(\.template-sheet \*, \.free-text-content \*, \.ProseMirror \*\)\)\s*\{\s*font-family: var\(--ueb-font-heading\);/)
  })

  it("la fuente legible usa Atkinson Hyperlegible Next también en los títulos y no toca el documento", () => {
    expect(css).toMatch(/:root\[data-a11y-reading-mode='true'\][^{]*\{[^}]*--ueb-font-heading: var\(--ueb-font-legible\)/)
    expect(css).toContain("--ueb-font-legible: 'Atkinson Hyperlegible Next'")
    expect(css).not.toContain("OpenDyslexic")
  })

  it("el tamaño del texto escala la raíz y el texto espaciado deja el documento como está", () => {
    expect(css).toMatch(/html\s*\{\s*font-size: calc\(100% \* var\(--font-scale, 1\.15\)\);/)
    expect(css).toContain("body :where(*:not(.template-sheet, .template-sheet *))")
    expect(css).toMatch(/\.template-sheet\s*\{\s*letter-spacing: normal;\s*word-spacing: normal;/)
  })

  it.each(["deuteranopia", "protanopia", "tritanopia", "high-contrast"])("el perfil %s cambia los colores en claro y en oscuro", (theme) => {
    expect(css).toContain(`:root[data-a11y-theme='${theme}'] {`)
    expect(css).toMatch(new RegExp(`:root\\.dark(\\[data-a11y-theme='${theme}'\\]|:is\\([^)]*'${theme}')`))
  })

  it("el alto contraste conserva el borde de insignias y avisos y el foco grueso", () => {
    expect(css).toMatch(/:root\[data-a11y-theme='high-contrast'\] :is\(\[data-slot='badge'\], \[data-slot='alert'\]\)\s*\{\s*border-color: currentColor;/)
    expect(css).toMatch(/:root\[data-a11y-theme='high-contrast'\] :focus-visible\s*\{\s*outline: 3px solid var\(--ring\);/)
  })

  it("usa el radio elegido por el usuario y la escala de radios y las sombras de la guía", () => {
    expect(css).toContain("--radius: 0.25rem;")
    expect(css).toContain("--radius-sm: calc(var(--radius) * 0.6);")
    expect(css).toContain("--radius-md: calc(var(--radius) * 0.8);")
    expect(css).toContain("--radius-xl: calc(var(--radius) * 1.4);")
    expect(css).toContain("--shadow-color: color-mix(in oklab, oklch(0.391 0.06 248) 10%, transparent);")
  })

  it("en las tablas del editor la selección no deja el texto en blanco y las celdas elegidas se marcan", () => {
    expect(css).toMatch(/\.ProseMirror-hideselection \*::selection\s*\{[^}]*color: currentColor;/)
    for (const file of ["../components/domain/configuration/TemplateFormGrid.css", "../components/domain/syllabus/FreeTextEditor.css"]) {
      const own = readFileSync(path.join(__dirname, file), "utf8")
      expect(own, file).toMatch(/\.ProseMirror-hideselection \*::selection\s*\{[^}]*color: currentColor;/)
      expect(own, file).not.toMatch(/\.ProseMirror-hideselection \*::selection\s*\{[^}]*color: inherit;/)
    }
    expect(css).toMatch(/\.ProseMirror :is\(td, th\)\.selectedCell::after\s*\{[^}]*background-color: color-mix\(in oklab, var\(--selection-background\)/)
  })

  it("las casillas dentro de una celda del formulario no muestran el tirador para cambiar su tamaño", () => {
    expect(css).toMatch(/\.teacher-form :is\(td, th\) textarea\s*\{\s*resize: none;/)
  })

  it("una palabra larga dentro de una casilla de tabla salta de línea y no ensancha la tabla", () => {
    expect(css).toMatch(/:is\(td, th\) textarea\s*\{[^}]*overflow-wrap: anywhere;[^}]*min-width: 0;/)
  })
})

