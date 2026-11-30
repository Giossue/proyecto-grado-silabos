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

  it("mantiene OpenDyslexic también en los títulos", () => {
    expect(css).toMatch(/html\[data-dyslexia='on'\]\s*\{\s*--ueb-font-heading: 'OpenDyslexic'/)
  })

  it("usa el radio, la escala de radios y las sombras de la guía", () => {
    expect(css).toContain("--radius: 0.375rem;")
    expect(css).toContain("--radius-sm: calc(var(--radius) * 0.6);")
    expect(css).toContain("--radius-md: calc(var(--radius) * 0.8);")
    expect(css).toContain("--radius-xl: calc(var(--radius) * 1.4);")
    expect(css).toContain("--shadow-color: color-mix(in oklab, oklch(0.391 0.06 248) 10%, transparent);")
  })
})
