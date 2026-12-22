// @vitest-environment node
import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"

const css = readFileSync(path.join(__dirname, "globals.css"), "utf8")
const rule = css.slice(css.indexOf(":root:not([data-a11y-theme='high-contrast']) .ai-button {"), css.indexOf("@keyframes ai-border-turn"))

describe("botón «Asistente IA»", () => {
  it("solo lleva un borde suave que gira, sin brillo ni icono de color", () => {
    expect(rule).toContain("border: 1px solid transparent;")
    expect(rule).toContain("var(--surface-ring)")
    expect(rule).toContain("--ai-fill: var(--control);")
    expect(rule).toContain("animation: ai-border-turn 6s linear infinite;")
    expect(css).not.toContain("ai-glow")
    expect(rule).not.toContain("box-shadow")
    expect(rule).not.toContain(".ai-button > svg")
  })
})
