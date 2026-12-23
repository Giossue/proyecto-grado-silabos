// @vitest-environment node
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

const css = readFileSync(path.join(__dirname, "globals.css"), "utf8")
const source = (file: string) => readFileSync(path.join(__dirname, "..", file), "utf8")
const SIDEBAR_FILES = ["components/AppShell.tsx", "components/AppSidebar.tsx", "components/AppSidebarHeader.tsx", "components/AppContent.tsx", "components/NavMain.tsx", "components/NavFooter.tsx", "layouts/WorkspaceLayout.tsx"]

describe("barra lateral de la librería de la UEB", () => {
  it("carga la hoja de la librería antes que la propia", () => {
    expect(css.startsWith('@import "@ueb-development/ui-core/globals.css";')).toBe(true)
    expect(css).not.toContain('@import "tailwindcss";')
  })

  it("usa el Sidebar de la librería y no una copia propia", () => {
    expect(existsSync(path.join(__dirname, "../components/ui/sidebar.tsx"))).toBe(false)
    for (const file of SIDEBAR_FILES) expect(source(file), file).not.toContain("@/components/ui/sidebar")
    expect(source("components/AppSidebar.tsx")).toContain('from "@ueb-development/ui-core/components/sidebar"')
  })

  it("no copia el efecto de la opción activa ni la cuadrícula: los pone la librería", () => {
    expect(css).not.toContain('[data-sidebar="menu-button"][data-active="true"]::before')
    expect(css).not.toContain("--sidebar-grid-opacity")
    expect(source("components/AppSidebar.tsx")).not.toContain("sidebar-grid.svg")
  })

  it("la cabecera mantiene su alto al ocultar el menú, alineada con el escudo", () => {
    expect(source("components/AppSidebarHeader.tsx")).not.toContain("app-header-compact-height")
    expect(css).not.toContain("--app-header-compact-height")
  })

  it("al abrir el menú, el contenido tiene desde el inicio su ancho final y los textos no se reacomodan", () => {
    const rule = css.slice(css.indexOf("[data-slot='sidebar'][data-state='expanded'] {"))
    expect(rule).toMatch(/sidebar-content-viewport'\], \[data-slot='sidebar-footer'\]\) \{\s*min-width: var\(--sidebar-width\);/)
    expect(rule).toMatch(/sidebar-menu-button'\] \{\s*transition-property: background-color, color, box-shadow;/)
  })
})
