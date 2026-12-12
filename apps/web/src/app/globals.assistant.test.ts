// @vitest-environment node
import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

const css = readFileSync(path.join(__dirname, "globals.css"), "utf8")

describe("animación de la ventana del asistente", () => {
  it("en celular entra y sale deslizándose todo su ancho", () => {
    expect(css).toMatch(/@keyframes assistant-enter \{\s*from \{\s*translate: 100% 0;/)
    expect(css).toMatch(/@keyframes assistant-exit \{\s*to \{\s*translate: 100% 0;/)
  })

  it("en pantallas anchas crece desde cero y el contenido se angosta poco a poco", () => {
    expect(css).toMatch(/@keyframes assistant-dock-enter \{\s*from \{\s*width: 0;/)
    expect(css).toMatch(/@keyframes assistant-dock-exit \{\s*to \{\s*width: 0;/)
    expect(css).toContain(".assistant-window > * {\n    width: var(--layout-assistant-width);")
  })

  it("con «Reducir efectos» no se anima", () => {
    expect(css).toContain("html[data-motion='none'] .assistant-window {\n  animation: none !important;")
  })
})
