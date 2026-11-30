// @vitest-environment node
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

const css = readFileSync(path.join(__dirname, "globals.css"), "utf8")
const sidebar = readFileSync(path.join(__dirname, "../components/ui/sidebar.tsx"), "utf8")
const appSidebar = readFileSync(path.join(__dirname, "../components/AppSidebar.tsx"), "utf8")

describe("animación del menú lateral de la plantilla de la UEB", () => {
  it("anima el borde, el destello, el hundimiento y el texto de la opción activa", () => {
    expect(css).toContain("--glass-time: 400ms;")
    expect(css).toContain("transition: --angle-1 500ms ease;")
    expect(css).toContain("transform: scale(0.95);")
    expect(css).toContain("transform: translateX(3px) scale(1.03);")
    expect(css).not.toContain("--sidebar-lens-angle")
  })

  it("desliza el icono con transición al pasar el cursor", () => {
    expect(sidebar).toContain("[&>svg:first-child]:transition-transform")
    expect(sidebar).not.toContain("[&>svg:first-child]:transition-surface")
    expect(css).not.toMatch(/\[data-sidebar="menu-button"\] > svg:first-child \{\s*transition:/)
  })

  it("dibuja la cuadrícula tenue al pie de la barra", () => {
    expect(existsSync(path.join(__dirname, "../../public/sidebar-grid.svg"))).toBe(true)
    expect(appSidebar).toContain("/sidebar-grid.svg")
  })
})
