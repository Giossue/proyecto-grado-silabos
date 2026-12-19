import { describe, expect, it } from "vitest"
import { cardTitleClass, clickableCardClass, clickableRowClass, rowButtonClass, rowLinkClass } from "./rowActivation"

const underlineRules = (classes: string): string[] => classes.split(/\s+/).filter((token) => token === "underline" || token.endsWith(":underline"))

describe("enlaces de una fila", () => {
  it.each([
    ["enlace", rowLinkClass],
    ["botón con aspecto de enlace", rowButtonClass],
  ])("el %s se subraya con el cursor sobre él, con el foco o con el cursor en cualquier parte de una fila que se puede pulsar", (_kind, classes) => {
    expect(underlineRules(classes)).toEqual(["hover:underline", "group-hover/row:underline", "focus-visible:underline"])
  })

  it("la tarjeta que se puede pulsar subraya su título con el cursor en cualquier parte de ella o con el foco", () => {
    expect(clickableCardClass.split(" ")).toEqual(["group/card", "cursor-pointer"])
    expect(underlineRules(cardTitleClass)).toEqual(["group-hover/card:underline", "group-focus-visible/card:underline"])
  })

  it("la fila que se puede pulsar es el grupo de su enlace, lleva el cursor de mano y, al pasarlo, subraya todo su texto como enlace", () => {
    expect(clickableRowClass.split(" ")).toEqual(["group/row", "cursor-pointer", "[&>td]:underline-offset-4", "hover:[&>td]:underline", "hover:[&>td]:text-primary-readable"])
  })
})
