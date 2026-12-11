import { describe, expect, it } from "vitest"
import { blockEnd, movedBlock, nestingOf, numberOf, shownBy } from "@/components/domain/configuration/templateFormNesting"
import type { DocumentNode } from "@silabos/shared/lib/templateDocument"

const field = (id: string, shownIf?: string) => ({
  id,
  label: id,
  quien_llena: "carrera" as "carrera" | "institucional",
  content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "response", attrs: { id: `r_${id}`, kind: "una", options: [{ const: "o1", title: "Sí" }], value: null } as never }] }] } as DocumentNode,
  ...(shownIf ? { show_if: { response: `r_${shownIf}`, options: ["o1"] } } : {}),
})
const list = [field("a"), field("b"), field("c", "b"), field("d", "c"), field("e", "b"), field("f"), field("g", "b")]
const ids = (fields: typeof list | null) => fields?.map(({ id }) => id).join("") ?? null

describe("preguntas que salen de otra", () => {
  it("van dentro de la suya mientras estén seguidas", () => {
    expect(list.map((_, index) => nestingOf(list, index))).toEqual([0, 0, 1, 2, 1, 0, 0])
    expect(blockEnd(list, 1)).toBe(5)
  })

  it("llevan el número de la suya, y la que sigue continúa la cuenta", () => {
    expect(list.map((item) => numberOf(list, item))).toEqual(["1", "2", "2.1", "2.1.1", "2.2", "3", "4"])
    const hidden = list.map((item) => (item.id === "a" ? { ...item, quien_llena: "institucional" as const } : item))
    expect(numberOf(hidden, hidden[2]!)).toBe("1.1")
  })

  it("se mueven en bloque y sin salir de la suya", () => {
    expect(ids(movedBlock(list, 1, -1))).toBe("bcdeafg")
    expect(ids(movedBlock(list, 1, 1))).toBe("afbcdeg")
    expect(ids(movedBlock(list, 5, -1))).toBe("afbcdeg")
    expect(ids(movedBlock(list, 4, -1))).toBe("abecdfg")
    expect([movedBlock(list, 2, -1), movedBlock(list, 4, 1), movedBlock(list, 3, 1), movedBlock(list, 0, -1), movedBlock(list, 6, 1)]).toEqual([null, null, null, null, null])
  })

  it("se van con la suya, aunque estén lejos", () => {
    expect(ids(shownBy(list, "b"))).toBe("cdeg")
    expect(shownBy(list, "a")).toEqual([])
  })
})
