// @vitest-environment node
import { describe, expect, it } from "vitest"
import { defineBlock } from "./blockDefinition"
import { officialDefinition } from "./officialTemplate"
import { phpIdentical, record, type PhpRecord } from "./phpValues"
import { blockDesigns, buildTable, designWithKeys, guardTable, lockedTable, readTable } from "./repeatableTable"
import { goldenTemplate } from "./testing"

const definition = officialDefinition()
const variables = Object.keys(definition.variables)
const stored = (kind: string): PhpRecord => record(definition.blocks[kind])
const rebuilt = (design: PhpRecord): PhpRecord => defineBlock(String(design.kind), buildTable(designWithKeys(structuredClone(design))), variables)
const comparable = (block: PhpRecord): PhpRecord => ({ label: block.label, props: block.props, value: block.value, rules: block.rules, layout: block.layout })

describe("lists the teacher fills with entries", () => {
  it("reads the official objectives and results as lists of entries", () => {
    const objectives = readTable("objetivos_especificos", stored("objetivos_especificos"), variables)
    const results = readTable("resultados_aprendizaje", stored("resultados_aprendizaje"), variables)

    expect(objectives.reason).toBeNull()
    expect(objectives.design).toMatchObject({
      kind: "objetivos_especificos",
      label: "Objetivos específicos",
      list: "objetivos",
      item: "objetivo",
      min: 1,
      max: 8,
      initial: 1,
      shape: "entries",
      entry: { max_length: 1000, multiline: true, help: "Escribe un objetivo específico." },
      same_count_as: null,
      columns: [],
    })
    expect(results.design).toMatchObject({ shape: "entries", list: "resultados", item: "resultado", same_count_as: "objetivos_especificos/objetivos" })
    expect(lockedTable("objetivos_especificos", stored("objetivos_especificos"), variables)).toBeNull()
    expect(lockedTable("resultados_aprendizaje", stored("resultados_aprendizaje"), variables)).toBeNull()
  })

  it("rebuilds both official lists byte for byte", () => {
    for (const kind of ["objetivos_especificos", "resultados_aprendizaje"]) {
      const design = readTable(kind, stored(kind), variables).design!
      const block = rebuilt(design)
      expect(phpIdentical(comparable(block), comparable(stored(kind)))).toBe(true)
      expect(JSON.stringify(block)).toBe(JSON.stringify(stored(kind)))
      expect(() => guardTable(kind, stored(kind), block, variables)).not.toThrow()
    }
  })

  it("builds the official objectives from scratch", () => {
    const design = {
      kind: "objetivos_especificos",
      label: "Objetivos específicos",
      item: "objetivo",
      min: 1,
      max: 8,
      initial: 1,
      band: null,
      shape: "entries",
      entry: { max_length: 1000, multiline: true, help: "Escribe un objetivo específico." },
      same_count_as: null,
      columns: [],
      extras: { rules: [] },
    }
    const block = rebuilt({ ...design, list: "objetivos" })
    const { errorMessage: _message, ...items } = record(record(record(stored("objetivos_especificos").value).objetivos).items)
    void _message
    expect(block.layout).toEqual(stored("objetivos_especificos").layout)
    expect(record(record(block.value).objetivos).items).toEqual(items)
    expect(rebuilt({ ...design, list: "resultados", item: "resultado", same_count_as: "objetivos_especificos/objetivos" }).value).toMatchObject({ resultados: { sameCountAs: "objetivos_especificos/objetivos" } })
  })

  it("keeps the entry error message only while the limit does not change", () => {
    const design = readTable("objetivos_especificos", stored("objetivos_especificos"), variables).design!
    const longer = rebuilt({ ...design, entry: { ...record(design.entry), max_length: 2000 } })
    expect(record(record(record(longer.value).objetivos).items).errorMessage ?? null).toBeNull()
    expect(record(record(record(rebuilt({ ...design, entry: { ...record(design.entry), help: "Otra ayuda" } }).value).objetivos).items).errorMessage).toBe("Un objetivo específico supera los 1000 caracteres.")
  })

  it("leaves the tables with rows exactly as before", () => {
    const golden = goldenTemplate().definition!
    const names = Object.keys(golden.variables)
    const original = record(golden.blocks.bibliografia)
    const books = readTable("bibliografia", original, names).design!
    const build = (design: PhpRecord): PhpRecord => defineBlock("bibliografia", buildTable(designWithKeys(structuredClone(design)), true), names)
    expect(Object.keys(books)).toEqual(["kind", "label", "list", "item", "min", "max", "initial", "band", "columns", "extras"])
    expect(phpIdentical(comparable(build(books)), comparable(original))).toBe(true)
    expect(JSON.stringify(build({ ...books, shape: "rows" }))).toBe(JSON.stringify(build(books)))
    expect(blockDesigns(definition).unidades.design).toBeNull()
  })
})
