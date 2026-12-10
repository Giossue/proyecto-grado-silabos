import { Schema, type Node as WordNode } from "@tiptap/pm/model"
import { EditorState, TextSelection, type Transaction } from "@tiptap/pm/state"
import { describe, expect, it, vi } from "vitest"
import { breakPage, isWideSheet, pageBreakKey, repeatMargins, singleBreaks, turnSheet, type WordSections } from "@/components/domain/configuration/templateWordSheets"

const schema = new Schema({
  nodes: {
    doc: { content: "block+", attrs: { bodySectPr: { default: null } } },
    paragraph: { group: "block", content: "text*", attrs: { paragraphProperties: { default: null }, pageBreakSource: { default: null }, sectionMargins: { default: null } } },
    table: { group: "block", content: "cell+" },
    cell: { content: "block+" },
    text: {},
  },
})

const section = (wide: boolean, ...more: string[]) => ({
  name: "w:sectPr",
  elements: [
    { name: "w:pgSz", attributes: wide ? { "w:w": "16838", "w:h": "11906", "w:orient": "landscape" } : { "w:w": "11906", "w:h": "16838" } },
    { name: "w:pgMar", attributes: { "w:top": "1440", "w:header": "720" } },
    ...more.map((id) => ({ name: "w:headerReference", attributes: { "w:type": "default", "r:id": id } })),
  ],
})

const TALL = section(false)
const WIDE = section(true)
const p = (text: string, sectPr?: object): WordNode => schema.node("paragraph", sectPr ? { paragraphProperties: { sectPr }, pageBreakSource: "sectPr" } : null, text ? [schema.text(text)] : [])
const table = (text: string): WordNode => schema.node("table", null, [schema.node("cell", null, [p(text)])])

const placeOf = (doc: WordNode, text: string): number => {
  let place = -1
  doc.descendants((node, position) => {
    if (place < 0 && node.isText && node.text === text) place = position
  })
  return place
}

const stateOf = (blocks: WordNode[], from: string, to: string = from): EditorState => {
  const doc = schema.node("doc", { bodySectPr: TALL }, blocks)
  return EditorState.create({ doc, plugins: [singleBreaks()], selection: TextSelection.create(doc, placeOf(doc, from), placeOf(doc, to) + to.length) })
}

const sheets = (state: EditorState): string[] =>
  state.doc.content.content.map((block) => {
    const size = (block.attrs.paragraphProperties as { sectPr?: ReturnType<typeof section> } | null)?.sectPr?.elements[0]!.attributes as Record<string, string> | undefined
    const mark = size === undefined ? "" : size["w:orient"] === "landscape" && Number(size["w:w"]) > Number(size["w:h"]) ? "↔" : "↕"
    return `${block.type.name === "table" ? "▦" : ""}${block.textContent}${mark}`
  })

const turn = (state: EditorState): EditorState => state.apply(turnSheet(state) as Transaction)

describe("«Hoja horizontal»", () => {
  it("deja el renglón del cursor en su propia hoja horizontal, y lo de antes y lo de después en vertical", () => {
    const before = stateOf([p("cinco"), p("seis"), p("siete")], "seis")
    const after = turn(before)

    expect(isWideSheet(before)).toBe(false)
    expect(isWideSheet(after)).toBe(true)
    expect(sheets(after)).toEqual(["cinco↕", "seis↔", "siete"])
    expect(after.doc.child(1).attrs).toMatchObject({ pageBreakSource: "sectPr", sectionMargins: { top: 1, header: 0.5, left: null } })
    expect(after.doc.child(1).attrs.paragraphProperties).toEqual({ sectPr: WIDE })
  })

  it("otra vez, todo vuelve a la misma hoja vertical", () => {
    const again = turn(turn(stateOf([p("cinco"), p("seis"), p("siete")], "seis")))

    expect(sheets(again)).toEqual(["cinco", "seis", "siete"])
    expect(again.doc.child(1).attrs).toMatchObject({ paragraphProperties: {}, pageBreakSource: null, sectionMargins: null })
  })

  it("con varios renglones elegidos, van juntos en una sola hoja", () => {
    expect(sheets(turn(stateOf([p("cinco"), p("seis"), p("tema"), p("siete")], "seis", "tema")))).toEqual(["cinco↕", "seis", "tema↔", "siete"])
    expect(sheets(turn(stateOf([p("cinco"), p("seis", WIDE), p("tema"), p("siete")], "tema")))).toEqual(["cinco", "seis", "tema↔", "siete"])
  })

  it("junto a otra hoja horizontal, se une a ella", () => {
    const wide = turn(stateOf([p("cinco"), p("seis"), p("tema"), p("siete")], "seis"))
    const next = wide.apply(wide.tr.setSelection(TextSelection.create(wide.doc, placeOf(wide.doc, "tema"))))
    expect(sheets(turn(next))).toEqual(["cinco↕", "seis", "tema↔", "siete"])

    const previous = wide.apply(wide.tr.setSelection(TextSelection.create(wide.doc, placeOf(wide.doc, "cinco"))))
    expect(sheets(turn(previous))).toEqual(["cinco", "seis↔", "tema", "siete"])
  })

  it("al volver a vertical una hoja entre dos, las otras horizontales quedan como estaban", () => {
    expect(sheets(turn(stateOf([p("a", WIDE), p("b", section(true, "rId9")), p("c", WIDE), p("d")], "b")))).toEqual(["a↔", "b↕", "c↔", "d"])
    expect(sheets(turn(stateOf([p("a", TALL), p("b", WIDE), p("c", section(true, "rId9")), p("d")], "b")))).toEqual(["a", "b↕", "c↔", "d"])
  })

  it("en el primer o el último renglón, deja siempre dónde seguir escribiendo en vertical", () => {
    expect(sheets(turn(stateOf([p("seis"), p("siete")], "seis")))).toEqual(["seis↔", "siete"])
    expect(sheets(turn(stateOf([p("cinco"), p("seis")], "seis")))).toEqual(["cinco↕", "seis↔", ""])
    expect(sheets(turn(stateOf([p("seis")], "seis")))).toEqual(["seis↔", ""])
  })

  it("con una tabla, gira la hoja de la tabla entera", () => {
    expect(sheets(turn(stateOf([p("cinco"), table("seis"), p(""), p("siete")], "seis")))).toEqual(["cinco↕", "▦seis", "↔", "siete"])
    expect(sheets(turn(stateOf([p("cinco"), table("seis"), p("siete")], "seis")))).toEqual(["cinco↕", "▦seis", "↔", "siete"])
    expect(sheets(turn(stateOf([table("cinco"), table("seis")], "seis")))).toEqual(["▦cinco", "↕", "▦seis", "↔", ""])
    expect(sheets(turn(stateOf([p("cinco"), table("seis"), p("")], "seis")))).toEqual(["cinco↕", "▦seis", "↔", ""])
  })

  it("sin una hoja conocida no hace nada", () => {
    const doc = schema.node("doc", null, [p("seis")])
    const state = EditorState.create({ doc })

    expect(turnSheet(state)).toBeNull()
    expect(isWideSheet(state)).toBe(false)
  })
})

describe("singleBreaks", () => {
  it("al partir con Enter el renglón que cierra una hoja, el cierre queda solo en el segundo", () => {
    const state = turn(stateOf([p("cinco"), p("seis"), p("siete")], "seis"))
    const split = state.apply(state.tr.split(placeOf(state.doc, "seis") + 2, 1, [{ type: schema.nodes.paragraph!, attrs: state.doc.child(1).attrs }]))

    expect(sheets(split)).toEqual(["cinco↕", "se", "is↔", "siete"])
  })

  it("no toca dos hojas seguidas que ya estaban", () => {
    const state = stateOf([p("a", section(true)), p("b", section(true)), p("c")], "c")

    expect(sheets(state.apply(state.tr.insertText("d")))).toEqual(["a↔", "b↔", "d"])
  })
})

describe("«Salto de página»", () => {
  const words = new Schema({
    nodes: {
      doc: { content: "block+" },
      paragraph: { group: "block", content: "inline*" },
      table: { group: "block", content: "paragraph+" },
      structuredContent: { group: "inline", inline: true, content: "text*" },
      hardBreak: { group: "inline", inline: true, attrs: { pageBreakType: { default: null } } },
      text: { group: "inline" },
    },
  })
  const line = (...content: WordNode[]): WordNode => words.node("paragraph", null, content)
  const said = (value: string): WordNode => words.text(value)
  const campo = (value: string): WordNode => words.node("structuredContent", null, [said(value)])

  const jump = (blocks: WordNode[], place: number, to: number = place) => {
    const doc = words.node("doc", null, blocks)
    const calls: string[] = []
    const editor = {
      state: EditorState.create({ doc, selection: TextSelection.create(doc, place, to) }),
      dispatch: (transaction: Transaction) => {
        calls.push(transaction.doc.toString())
      },
      commands: {
        setTextSelection: ({ from }: { from: number }) => Boolean(calls.push(`cursor ${from}`)),
        insertPageBreak: () => Boolean(calls.push("salto")),
        splitRunToParagraph: () => calls.push("partir") === 0,
        splitBlock: () => Boolean(calls.push("renglón")),
      },
    }
    breakPage(editor)
    return calls
  }

  it("parte el renglón, para que la hoja nueva se vea al momento", () => {
    expect(jump([line(said("Uno"))], 4)).toEqual(["salto", "partir", "renglón"])
    expect(jump([line(said("Uno"))], 2, 4)).toEqual(["cursor 4", "salto", "partir", "renglón"])
  })

  it("en un campo, va antes o después de él", () => {
    const blocks = [line(said("Uno")), line(campo("Dato"))]
    expect(jump(blocks, 8)[0]).toBe("cursor 12")
    expect(jump(blocks, 7)[0]).toBe("cursor 6")
  })

  it("en una tabla, pasa la tabla entera a la hoja siguiente", () => {
    expect(jump([line(said("Uno")), words.node("table", null, [line(said("celda"))])], 9)).toEqual(['doc(paragraph("Uno"), paragraph(hardBreak), table(paragraph("celda")))'])
  })

  it("al comienzo de la hoja, deja un renglón antes: SuperDoc no muestra un salto sin nada arriba", () => {
    expect(jump([line()], 1)).toEqual(["renglón", "salto", "partir", "renglón"])
  })

  it("también con Ctrl+Enter, y solo con esas teclas", () => {
    const onPress = vi.fn()
    const press = (init: KeyboardEventInit) => pageBreakKey(onPress).props.handleKeyDown!.call({} as never, {} as never, new KeyboardEvent("keydown", init))

    expect([press({ key: "Enter", ctrlKey: true }), press({ key: "Enter", metaKey: true }), press({ key: "Enter" }), press({ key: "Enter", ctrlKey: true, shiftKey: true }), press({ key: "a", ctrlKey: true })]).toEqual([true, true, false, false, false])
    expect(onPress).toHaveBeenCalledTimes(2)
  })
})

describe("repeatMargins", () => {
  it("pone en las hojas siguientes el encabezado y el pie que no tienen", () => {
    const setHeaderFooterRef = vi.fn()
    const items = [{ address: "una", headerRefs: { default: "rId2" } }, { address: "dos", footerRefs: { default: "rId3" } }, { address: "tres", headerRefs: { default: "rId4" } }, { address: "cuatro" }]
    repeatMargins({ list: () => ({ items }), setHeaderFooterRef } as WordSections)

    expect(setHeaderFooterRef.mock.calls.map(([input]) => Object.values(input as object))).toEqual([
      ["dos", "header", "default", "rId2"],
      ["tres", "footer", "default", "rId3"],
      ["cuatro", "header", "default", "rId4"],
      ["cuatro", "footer", "default", "rId3"],
    ])
  })
})
