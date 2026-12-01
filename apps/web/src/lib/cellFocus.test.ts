import { afterEach, describe, expect, it } from "vitest"
import { focusCellControl } from "@/lib/cellFocus"

const press = (target: Element): boolean => {
  const event = new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 })
  Object.defineProperty(event, "target", { value: target })
  focusCellControl(event)
  return event.defaultPrevented
}

afterEach(() => {
  document.body.innerHTML = ""
})

describe("clic en una celda de tabla", () => {
  it("como en Word, un clic en cualquier parte de la celda deja el cursor al final de su casilla", () => {
    document.body.innerHTML = '<table><tbody><tr><td id="cell"><textarea id="box">Clase 1</textarea></td></tr></tbody></table>'
    expect(press(document.getElementById("cell")!)).toBe(true)
    const box = document.getElementById("box") as HTMLTextAreaElement
    expect(document.activeElement).toBe(box)
    expect(box.selectionStart).toBe("Clase 1".length)
  })

  it("no cambia nada al hacer clic sobre la casilla misma, en una celda con varias casillas, en una desactivada ni en el editor de texto", () => {
    document.body.innerHTML = [
      '<table><tbody><tr>',
      '<td id="own"><textarea id="box">Texto</textarea></td>',
      '<td id="two"><input id="a" /><input id="b" /></td>',
      '<td id="off"><textarea disabled></textarea></td>',
      '</tr></tbody></table>',
      '<div class="ProseMirror"><table><tbody><tr><td id="rich"><p>Celda</p></td></tr></tbody></table></div>',
    ].join("")
    expect(press(document.getElementById("box")!)).toBe(false)
    expect(press(document.getElementById("two")!)).toBe(false)
    expect(press(document.getElementById("off")!)).toBe(false)
    expect(press(document.getElementById("rich")!)).toBe(false)
    expect(document.activeElement).toBe(document.body)
  })
})
