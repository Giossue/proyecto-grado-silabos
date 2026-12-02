import { describe, expect, it } from "vitest"
import { partOf } from "./reviewComments"

const fieldWith = (html: string): HTMLElement => {
  const field = document.createElement("div")
  field.innerHTML = html
  return field
}

describe("partOf", () => {
  it("numbers list entries across the whole field, also when each entry is its own list", () => {
    const field = fieldWith("<ul><li><p>Uno</p></li></ul><ul><li><p>Dos</p></li></ul><ul><li><p>Tres</p></li></ul>")
    const second = field.querySelectorAll("p")[1]!

    expect(partOf(second.firstChild, field)).toBe("Punto 2")
  })

  it("numbers entries of a single list in order and ignores nested items", () => {
    const field = fieldWith("<ol><li>Uno<ul><li>Sub</li></ul></li><li>Dos</li></ol>")
    const items = field.querySelectorAll("li")

    expect(partOf(items[2]!.firstChild, field)).toBe("Punto 2")
    expect(partOf(items[1]!.firstChild, field)).toBe("Punto 1")
  })

  it("names a table cell by its row and column header", () => {
    const field = fieldWith("<table><tr><th>Unidad</th><th>Semana</th></tr><tr><td>A</td><td>1</td></tr><tr><td>B</td><td>2</td></tr></table>")
    const cell = field.querySelectorAll("td")[3]!

    expect(partOf(cell.firstChild, field)).toBe("Fila 2 › Semana")
  })
})
