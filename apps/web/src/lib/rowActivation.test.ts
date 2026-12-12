import { describe, expect, it } from "vitest"
import { clickableRowClass, rowButtonClass, rowLinkClass } from "./rowActivation"

const underlineRules = (classes: string): string[] => classes.split(/\s+/).filter((token) => token === "underline" || token.endsWith(":underline"))

describe("enlaces de una fila", () => {
  it.each([
    ["enlace", rowLinkClass],
    ["botón con aspecto de enlace", rowButtonClass],
  ])("el %s se subraya con el cursor sobre él, con el foco o con el cursor en cualquier parte de una fila que se puede pulsar", (_kind, classes) => {
    expect(underlineRules(classes)).toEqual(["hover:underline", "group-hover/row:underline", "focus-visible:underline"])
  })

  it("la fila que se puede pulsar es el grupo de su enlace y lleva el cursor de mano", () => {
    expect(clickableRowClass.split(" ")).toEqual(["group/row", "cursor-pointer"])
  })
})
