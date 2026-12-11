// @vitest-environment node
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const css = readFileSync(join("src", "app", "globals.css"), "utf8").replace(/\s+/g, " ")

describe("celdas de las tablas", () => {
  it("en el documento parten las palabras solo entre palabras, salvo una que no cabe sola", () => {
    expect(css).toContain(".template-sheet .free-text-table :is(td, th) { overflow-wrap: break-word; word-break: normal; }")
  })

  it("una celda que se llena, bloqueada, se pinta entera y su control queda transparente", () => {
    expect(css).toContain(":is(.teacher-form, [data-slot='table']) td[data-editable-cell]:has(:disabled) { background-color: color-mix(in oklab, var(--input) 50%, transparent); }")
    expect(css).toContain(".dark :is(.teacher-form, [data-slot='table']) td[data-editable-cell]:has(:disabled) { background-color: color-mix(in oklab, var(--input) 80%, transparent); }")
    expect(css).toContain(":is(.teacher-form, [data-slot='table']) td[data-editable-cell] :disabled { background-color: transparent !important; }")
  })

  it("los campos del formulario se marcan al pasar y al hacer clic igual que una celda", () => {
    expect(css).toContain("td[data-editable-cell]:focus-within { outline: 2px solid var(--ring); outline-offset: -2px; }")
    expect(css).toContain(".teacher-form :is([data-slot='input'], [data-slot='textarea'], [data-slot='select-trigger'], [data-slot='popover-trigger'], .free-text-editor):not(td *, .free-text-editor *) {")
    expect(css).toContain("&:is(:focus-visible, [aria-expanded='true'], .free-text-editor:focus-within) { background-color: var(--control); outline: 2px solid var(--ring); outline-offset: -2px; }")
    expect(css).toContain("&:hover:not(:disabled, [aria-disabled='true'], [data-disabled]) { background-color: var(--control-hover); }")
  })
})
