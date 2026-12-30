// @vitest-environment node
import { DEFAULT_INSTRUCTIONS } from "@silabos/shared/lib/assistantInstructions"
import { describe, expect, it, vi } from "vitest"
import { DocumentReaderCut, DocumentReaderUnavailable, type DocumentReader, type ReadRequest } from "../ai/documentReader"
import type { Consumption } from "../ai/consumption"
import type { AiUsage } from "../ai/gateway"
import { buildSupportDocumentOutline, OUTLINE_OUTPUT, passesOf, queueMissingOutlines, type DocumentOutline, type MissingOutline, type OutlineSource, type SupportDocumentOutlineDeps } from "./supportDocumentOutline"
import { createSupportDocumentOutlineJob } from "./supportDocumentOutlineJob"

const section = (titulo: string, desde: number, hasta: number, resumen = `Resumen de ${titulo}.`, trata = `Sobre ${titulo}.`) => ({ titulo, desde, hasta, trata, resumen })
const unnamed = (desde: number, hasta: number) => section("Páginas sin nombrar en el índice", desde, hasta, "", "")
const fact = (dato: string, pagina: number, ...asignaturas: string[]) => ({ dato, pagina, ...(asignaturas.length === 0 ? {} : { asignaturas }) })
const grid = (titulo: string, desde: number, hasta: number, filas: unknown[] = [["Claridad", "Bajo"]], columnas: unknown[] = ["Criterio", "Nivel 1"]) => ({ titulo, desde, hasta, columnas, filas })
const written = (outline: object) => JSON.stringify({ datos: [], ...outline })
const PDF = Buffer.from("%PDF")

function world(answer: string | Error = written({ trata: "Reglas de las prácticas.", secciones: [section("Capítulo 1", 1, 3)] }), source: Partial<OutlineSource> | null = {}) {
  const state = { current: "o-1" }
  const saved: { documentId: string; originalId: string; outline: DocumentOutline }[] = []
  const asked: ReadRequest[] = []
  const consumed: Consumption[] = []
  const found: OutlineSource | null = source === null ? null : { originalId: "o-1", title: "Reglamento de prácticas", indexed: false, stored: false, careerId: "c-1", uploadedBy: "u-1", pdf: { fileId: "v-1", disk: "s3", path: "a/b.pdf" }, ...source }
  const deps: SupportDocumentOutlineDeps = {
    store: {
      source: async () => found,
      saveOutline: async (documentId, originalId, outline) => {
        if (originalId !== state.current) return false
        saved.push({ documentId, originalId, outline })
        return true
      },
      saveConsumption: async (_documentId, _source, spent) => void consumed.push(spent),
      missing: async () => [],
    },
    reader: vi.fn(async () => ({
      read: async (request: ReadRequest, spent?: (model: string, usage: AiUsage) => void) => {
        asked.push(request)
        spent?.("gemini-helium", { prompt: 10_000, cached: 0, completion: 2_000 })
        if (answer instanceof Error) throw answer
        return answer
      },
    })),
    instructions: async () => DEFAULT_INSTRUCTIONS,
    file: vi.fn(async () => PDF),
    pageCount: async () => 9,
    now: () => Date.UTC(2026, 11, 24, 15),
    warn: vi.fn(),
  }
  return { deps, saved, asked, consumed, state }
}

const build = (deps: SupportDocumentOutlineDeps) => buildSupportDocumentOutline("d-1", "o-1", deps)

describe("building the card of a support document", () => {
  const pagesAsked = (question: string) => /páginas (\d+) a (\d+);/.exec(question)?.slice(1).map(Number) ?? "todo"

  function reading(pages: number, answer: (pages: number[] | "todo", question: string) => string | Error) {
    const { deps, saved } = world()
    const questions: string[] = []
    deps.pageCount = async () => pages
    deps.reader = async () => ({
      read: async ({ question }, spent) => {
        questions.push(question)
        spent?.("gemini-helium", { prompt: 10_000, cached: 0, completion: 2_000 })
        const given = answer(pagesAsked(question), question)
        if (given instanceof Error) throw given
        return given
      },
    })
    return { deps, saved, questions }
  }

  it("asks for what Administration wrote about the data, the tables and what to leave out, without touching the form of the answer", async () => {
    const { deps, questions } = reading(9, () => written({ trata: "x", secciones: [] }))
    deps.instructions = async () => ({ ficha_datos: "TIC y horarios de laboratorio", ficha_tablas: "Los horarios.", ficha_omitir: "La portada" })
    await build(deps)

    const [asked] = questions
    expect(asked).toContain("Va ahí TIC y horarios de laboratorio. Escríbelo con el detalle")
    expect(asked).toContain("En «tablas» copia completas, con el texto del documento, los horarios. Son como mucho 30.")
    expect(asked).toContain("\nDeja «resumen» vacío, sin quitar la sección, si solo trata la portada.\n")
    expect(asked).toContain("también las que no sirven para un sílabo: entre todas nombran cada página")
    expect(asked).toContain("En ninguna parte pongas datos personales.")
    expect(asked).toContain("Responde solo con un objeto JSON")
    expect(asked).toMatch(/escala o una tabla de rangos.+redondeo.+ponla en el «resumen».+un ejemplo con números/u)
    expect(asked).toMatch(/dos partes del documento dan un dato distinto.+en las dos secciones/u)
    expect(asked).not.toContain("matrículas")
  })

  it("asks for no tables when that part is empty, and leaves out the sentence of any other empty part", async () => {
    const { deps, questions } = reading(45, () => written({ trata: "x", secciones: [] }))
    deps.instructions = async () => ({ ficha_datos: " ", ficha_tablas: "", ficha_omitir: "" })
    await build(deps)

    expect(questions).toHaveLength(2)
    for (const asked of questions) {
      expect(asked).not.toContain("tablas\"")
      expect(asked).not.toContain("En «tablas»")
      expect(asked).not.toMatch(/, las tablas y|Una tabla que/)
      expect(asked).not.toContain("Deja «resumen» vacío")
      expect(asked).not.toContain("Va ahí")
      expect(asked).toContain("listas con «- » y negritas. Escríbelo con el detalle")
    }
  })

  it("asks the chosen reader for the card of the whole PDF and saves its summary, facts, tables and sections for that file", async () => {
    const { deps, saved, asked } = world("Aquí está:\n```json\n" + written({ trata: " Regula las\nprácticas. ", datos: [fact(" Nota mínima:\n7 sobre 10 ", 8), fact("Asistencia: 75 %", 2)], secciones: [section("Capítulo 2", 4, 9), section("Capítulo 1", 1, 3)], tablas: [grid(" Rúbrica\noral ", 4, 5, [["Claridad", 1], ["Orden\n", null]])] }) + "\n```")

    await build(deps)

    expect(deps.file).toHaveBeenCalledWith("s3", "a/b.pdf")
    expect(asked).toHaveLength(1)
    expect(asked[0].documents).toEqual([{ number: 1, title: "Reglamento de prácticas", fileId: "v-1", pdf: PDF }])
    expect(asked[0].question).toContain("9 páginas")
    expect(asked[0].question).toContain("solo con un objeto JSON")
    expect(asked[0]).toMatchObject({ json: true, output: OUTLINE_OUTPUT })
    expect(asked[0].question).not.toContain("Esta vez pon solo")
    expect(saved).toEqual([{ documentId: "d-1", originalId: "o-1", outline: { trata: "Regula las prácticas.", datos: [fact("Nota mínima: 7 sobre 10", 8), fact("Asistencia: 75 %", 2)], tablas: [grid("Rúbrica oral", 4, 5, [["Claridad", "1"], ["Orden", ""]])], secciones: [section("Capítulo 1", 1, 3), section("Capítulo 2", 4, 9)] } }])
  })

  it("notes what each reading cost, also when the card fails or cannot be noted", async () => {
    const paid = { use: "documento", model: "gemini-helium", times: 1, usage: { prompt: 10_000, cached: 0, completion: 2_000 }, usd: 0.03 }
    const good = world()
    await build(good.deps)
    expect(good.consumed).toEqual([paid])

    const broken = world("{roto")
    await expect(build(broken.deps)).rejects.toThrow("ficha válida")
    expect(broken.consumed).toEqual([{ ...paid, usage: { prompt: 20_000, cached: 0, completion: 4_000 }, usd: 0.06 }])

    const deaf = world()
    deaf.deps.store.saveConsumption = async () => Promise.reject(new Error("sin base"))
    await build(deaf.deps)
    expect(deaf.saved).toHaveLength(1)
    expect(vi.mocked(deaf.deps.warn).mock.calls).toEqual([[expect.stringContaining("No se pudo guardar lo que costó"), { documento_apoyo_id: "d-1", error: "sin base" }]])

    const unpaid = world()
    unpaid.deps.reader = async () => ({ read: async () => Promise.reject(new DocumentReaderUnavailable("caído")) })
    await expect(build(unpaid.deps)).rejects.toThrow("caído")
    expect(unpaid.consumed).toEqual([])
  })

  it("waits for the parts still being read before noting the cost, when one of them fails", async () => {
    const { deps, consumed } = world()
    deps.pageCount = async () => 160
    let calls = 0
    deps.reader = async () => ({
      read: async (_request, spent) => {
        const call = ++calls
        if (call === 2) throw new DocumentReaderUnavailable("caído")
        await new Promise((resolve) => setTimeout(resolve, call === 1 ? 0 : 20))
        spent?.("gemini-helium", { prompt: 10_000, cached: 0, completion: 2_000 })
        return written({ trata: "Uno.", secciones: [] })
      },
    })

    await expect(build(deps)).rejects.toThrow("caído")
    expect(calls).toBe(4)
    expect(consumed).toEqual([expect.objectContaining({ times: 1, usage: { prompt: 30_000, cached: 0, completion: 6_000 } })])
  })

  it("drops malformed sections and those outside the document, and keeps at most eighty", async () => {
    const good = Array.from({ length: 90 }, (_, index) => section(`S${index}`, 1, 1))
    const { deps, saved } = world(written({ trata: "x".repeat(400), secciones: [section("Fuera", 5, 10), section("Al revés", 4, 2), section("Cero", 0, 1), section(" ", 1, 1), section("t".repeat(151), 1, 1), { titulo: "Sin páginas", trata: "" }, 5, ...good] }))

    await build(deps)

    expect(saved[0].outline.secciones).toHaveLength(81)
    expect(saved[0].outline.secciones[0].titulo).toBe("S0")
    expect(saved[0].outline.secciones.at(-1)).toEqual(unnamed(2, 9))
    expect(saved[0].outline.trata).toHaveLength(300)
  })

  it("keeps which subjects a fact is about, whole tables included, and treats one without usable names as general", async () => {
    const table = Array.from({ length: 90 }, (_, index) => fact(`Contenido ${index}`, 3, `Materia ${index}`))
    const { deps, saved } = world(written({ trata: "x", secciones: [], datos: [{ dato: "Habilidad: Adaptabilidad", pagina: 3, asignaturas: [" Cálculo\nI ", "", 7] }, { dato: "General", pagina: 1, asignaturas: [] }, ...table] }))

    await build(deps)

    expect(saved[0].outline.datos.slice(0, 2)).toEqual([fact("Habilidad: Adaptabilidad", 3, "Cálculo I"), fact("General", 1)])
    expect(saved[0].outline.datos).toHaveLength(92)
  })

  it("drops malformed facts and those outside the document, cuts the long ones and keeps at most forty general ones", async () => {
    const good = Array.from({ length: 70 }, (_, index) => fact(`Dato ${index}`, 1))
    const { deps, saved } = world(written({ trata: "x", secciones: [], datos: [fact("Fuera", 10), fact("Cero", 0), fact(" ", 1), { dato: "Sin página" }, 5, fact("d".repeat(700), 1), ...good] }))

    await build(deps)

    expect(saved[0].outline.datos).toHaveLength(40)
    expect(saved[0].outline.datos[0].dato).toHaveLength(600)
    expect(saved[0].outline.datos[1]).toEqual(fact("Dato 0", 1))
  })

  it("keeps no table that is broken, too large or outside the document, and says where the broken ones were", async () => {
    const tablas = [
      grid("Buena", 1, 2), grid("Fuera", 8, 10), grid("Al revés", 4, 2), { titulo: "Sin páginas" }, 5,
      grid(" ", 3, 3), grid("Fila corta", 3, 3, [["Claridad"]]), grid("Fila larga", 3, 3, [["a", "b", "c"]]), grid("Sin filas", 3, 3, []), grid("Una columna", 3, 3, [["a"]], ["A"]),
      grid("Casilla rara", 3, 3, [["a", { b: 1 }]]), grid("Muchas filas", 3, 3, Array.from({ length: 101 }, () => ["a", "b"])), grid("Enorme", 3, 3, [["a", "x".repeat(20_000)]]),
    ]
    const { deps, saved } = world(written({ trata: "x", secciones: [], tablas }))

    await build(deps)

    expect(saved[0].outline.tablas).toEqual([grid("Buena", 1, 2)])
    expect(saved[0].outline.secciones).toHaveLength(10)
    expect(saved[0].outline.secciones).toContainEqual(section("Tabla «Fila corta», completa solo en el PDF", 3, 3, "", ""))
    expect(saved[0].outline.secciones).toContainEqual(section("Tabla completa solo en el PDF", 3, 3, "", ""))
    expect(vi.mocked(deps.warn).mock.calls).toEqual(Array.from({ length: 8 }, () => [expect.stringContaining("no se guardó"), { documento_apoyo_id: "d-1", paginas: "3-3" }]))
  })

  it("keeps apart two tables with the same title in the same answer, and their repeated rows", async () => {
    const tablas = [grid("Rúbrica", 8, 8, [["Puntualidad", "5"], ["Subtotal", "5"], ["Orden", "5"], ["Subtotal", "5"]]), grid("Rúbrica", 9, 9, [["Puntualidad", "5"], ["Aporte", "3"]])]
    const { deps, saved } = world(written({ trata: "x", secciones: [], tablas }))

    await build(deps)

    expect(saved[0].outline.tablas).toEqual(tablas)
  })

  it("keeps whole a table that the second batch gives from its real first page, and drops it with a notice if joining it makes it too large", async () => {
    const rows = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, index) => [`Fila ${from + index}`, "x"])
    const cases = [[rows(1, 4), rows(1, 10), rows(1, 10)], [rows(1, 90), rows(91, 180), null], [rows(1, 10), rows(5, 10), rows(1, 10)]] as const
    for (const [first, second, whole] of cases) {
      const { deps, saved } = reading(60, (pages) => written({ trata: "Guía.", secciones: [], tablas: [pages[0] === 1 ? grid("Rúbrica", 29, 30, first as string[][]) : grid("Rúbrica", 29, 33, second as string[][])] }))

      await build(deps)

      expect(saved[0].outline.tablas).toEqual(whole === null ? [] : [grid("Rúbrica", 29, 33, whole as string[][])])
      expect(saved[0].outline.secciones).toEqual(whole === null ? [unnamed(1, 28), section("Tabla «Rúbrica», completa solo en el PDF", 29, 33, "", ""), unnamed(34, 60)] : [unnamed(1, 60)])
    }
  })

  it("keeps the card a document already has when the new one comes reduced or with a part missing, and fails so it is tried again", async () => {
    for (const [pages, broken] of [[8, (count: number) => count === 1], [45, (count: number) => count > 1]] as const) {
      const { deps, saved, questions } = reading(pages, () => (broken(questions.length) ? "{roto" : written({ trata: "Reglas.", datos: [fact("Uno", 1)], secciones: [] })))
      const { source } = deps.store
      deps.store.source = async (id) => ({ ...(await source(id))!, stored: true })

      await expect(build(deps)).rejects.toThrow("se conserva la que ya tenía")
      expect(saved).toEqual([])
    }
  })

  it("joins a table that crosses two batches, without repeating its rows", async () => {
    const { deps, saved } = reading(60, (pages) =>
      written({ trata: "Guía.", secciones: [], tablas: pages[0] === 1 ? [grid("Rúbrica", 28, 30, [["a", "1"], ["b", "2"]])] : [grid("Rúbrica", 31, 33, [["b", "2"], ["c", "3"]]), grid("Rúbrica", 50, 50, [["z", "9"]])] }),
    )

    await build(deps)

    expect(saved[0].outline.tablas).toEqual([grid("Rúbrica", 28, 33, [["a", "1"], ["b", "2"], ["c", "3"]]), grid("Rúbrica", 50, 50, [["z", "9"]])])
  })

  it("fails, so the job tries again, when the answer has no usable index or the reader does not answer", async () => {
    for (const answer of ["No puedo.", "{roto", "[]", written({ trata: "", secciones: [] }), new Error("caído")]) {
      const { deps, saved } = world(answer)
      await expect(build(deps), String(answer)).rejects.toThrow()
      expect(saved).toEqual([])
    }
  })

  it("asks again without the data by subject when the card comes broken, or cut in a short document", async () => {
    for (const first of [new DocumentReaderCut(), "{\"resumen\": \"a medias"]) {
      const { deps, saved, questions } = reading(8, () => (questions.length > 1 ? written({ trata: "Reglas.", datos: [fact("Asistencia: 70 %", 2)], secciones: [] }) : first))

      await build(deps)

      expect(questions).toHaveLength(2)
      expect(questions[0]).toContain("Pasa completas las tablas por asignatura")
      expect(questions[0]).toContain("En «tablas» copia completas")
      expect(questions[1]).not.toContain("asignaturas\"")
      expect(questions[1]).not.toContain("tablas\"")
      expect(questions[1]).toContain("Deja «datos» vacío")
      expect(saved[0].outline).toEqual({ trata: "Reglas.", datos: [fact("Asistencia: 70 %", 2)], tablas: [], secciones: [unnamed(1, 8)] })
    }
  })

  it("speaks of tables in a batch only when it asks for them", async () => {
    const { deps, questions } = reading(45, () => (questions.length % 2 === 1 ? "{roto" : written({ trata: "x", datos: [], secciones: [] })))
    await build(deps)
    expect(questions[0]).toContain("solo las secciones, las tablas y los datos que están en las páginas")
    expect(questions[1]).toContain("solo las secciones y los datos que están en las páginas")
    expect(questions[1]).not.toMatch(/las tablas y los datos|Una tabla que/)
  })

  it("splits the pages in two when the card comes cut, and joins both halves without losing the data by subject", async () => {
    const { deps, saved, questions } = reading(30, (pages) => {
      if (pages === "todo") return new DocumentReaderCut()
      return written({ trata: "Proyecto.", datos: [fact(`Desde ${pages[0]}`, pages[0], "Cálculo I"), fact("De otra parte", pages[0] === 1 ? 30 : 1)], secciones: [section(`Parte ${pages[0]}`, pages[0], pages[1])] })
    })

    await build(deps)

    expect(questions.map(pagesAsked)).toEqual(["todo", [1, 15], [16, 30]])
    expect(saved[0].outline).toEqual({ trata: "Proyecto.", datos: [fact("Desde 1", 1, "Cálculo I"), fact("Desde 16", 16, "Cálculo I")], tablas: [], secciones: [section("Parte 1", 1, 15), section("Parte 16", 16, 30)] })
  })

  it("never asks more than five times for the same pages, however many times it comes cut", async () => {
    const { deps, questions } = reading(40, () => new DocumentReaderCut())

    await expect(build(deps)).rejects.toThrow("ficha válida")

    expect(questions.map((question) => [pagesAsked(question), question.includes("Deja «datos» vacío")])).toEqual([["todo", false], [[1, 20], false], [[1, 20], true], [[21, 40], false], [[21, 40], true]])
  })

  it("reads a long document in batches of pages that share the space of the card", async () => {
    expect([1, 40, 41, 100].map((pages) => passesOf(pages).map(({ from, to }) => `${from}-${to}`))).toEqual([["1-1"], ["1-40"], ["1-21", "22-41"], ["1-34", "35-68", "69-100"]])

    const { deps, saved, questions } = reading(100, (pages) => written({ trata: `Desde ${pages[0]}`, datos: Array.from({ length: 50 }, (_, index) => fact(`Dato ${pages[0]}-${index}`, Number(pages[0]))), secciones: [] }))
    await build(deps)

    expect(questions.map(pagesAsked)).toEqual([[1, 34], [35, 68], [69, 100]])
    expect(questions[0]).toContain("son como mucho 20.")
    expect(saved[0].outline.trata).toBe("Desde 1")
    expect(saved[0].outline.datos).toHaveLength(60)
    expect(new Set(saved[0].outline.datos.map(({ pagina }) => pagina))).toEqual(new Set([1, 35, 69]))
  })

  it("keeps the rest of the card when one part cannot be built, however it fails after being paid, and says which", async () => {
    for (const failure of ["{roto", new DocumentReaderUnavailable("vacía"), new DocumentReaderCut()]) {
      const { deps, saved } = reading(45, (pages) => (pages[0] === 1 ? written({ trata: "Proyecto.", datos: [fact("Uno", 1)], secciones: [] }) : failure))

      await build(deps)

      expect(saved[0].outline.datos).toEqual([fact("Uno", 1)])
      expect(vi.mocked(deps.warn).mock.lastCall).toEqual([expect.stringContaining("no se pudo armar"), { documento_apoyo_id: "d-1", paginas: expect.stringMatching(/-45$/) }])
    }
  })

  it("keeps a chapter that crosses two batches, whole and only once", async () => {
    const { deps, saved } = reading(60, (pages) =>
      written({ trata: "Proyecto.", datos: [], secciones: pages[0] === 1 ? [section("Uno", 1, 25), section("Dos", 26, 40)] : [section("Dos", 31, 40), section("Dos", 26, 40), section("Tres", 41, 60), section("Fuera", 50, 61)] }),
    )

    await build(deps)

    expect(saved[0].outline.secciones).toEqual([section("Uno", 1, 25), section("Dos", 26, 40), section("Tres", 41, 60)])
  })

  it("names every page, also the ones the answer forgot, and keeps the Markdown of each summary up to its limit", async () => {
    const long = Array.from({ length: 400 }, (_, index) => `- Dato ${index} con su detalle`).join("\n")
    const { deps, saved } = world(written({ trata: "Reglas.", secciones: [section("Actas", 2, 3, "", "Quién autoriza corregir un acta"), section("Notas", 5, 7, "- Mínimo **7**.\r\n\n\n- Escala de 0 a 10. "), section("Anexos", 9, 9, long)] }))

    await build(deps)

    const { secciones } = saved[0].outline
    expect(secciones.map(({ titulo, desde, hasta }) => [titulo, desde, hasta])).toEqual([["Páginas sin nombrar en el índice", 1, 1], ["Actas", 2, 3], ["Páginas sin nombrar en el índice", 4, 4], ["Notas", 5, 7], ["Páginas sin nombrar en el índice", 8, 8], ["Anexos", 9, 9]])
    expect(secciones[1]).toMatchObject({ trata: "Quién autoriza corregir un acta", resumen: "" })
    expect(secciones[3].resumen).toBe("- Mínimo **7**.\n\n- Escala de 0 a 10.")
    expect([...secciones[5].resumen].length).toBeLessThanOrEqual(8020)
    expect(secciones[5].resumen).toMatch(/con su detalle\n\(Sigue en el PDF\)$/)
  })

  it("joins the summaries of a chapter that two batches read in part", async () => {
    const { deps, saved } = reading(60, (pages) => written({ trata: "Guía.", secciones: pages[0] === 1 ? [section("Uno", 1, 30, "- Primera parte.")] : [section("Uno", 31, 60, "- Segunda parte.")] }))

    await build(deps)

    expect(saved[0].outline.secciones).toEqual([section("Uno", 1, 60, "- Primera parte.\n- Segunda parte.")])
  })

  it("does not ask twice when the reader is down, because nothing was read or paid", async () => {
    const { deps } = world()
    const read = vi.fn(async () => Promise.reject(new DocumentReaderUnavailable("caído")))
    deps.reader = async () => ({ read })

    await expect(build(deps)).rejects.toThrow("caído")
    expect(read).toHaveBeenCalledTimes(1)
  })

  it("tries the whole card again later when the reading fails after only checking the pages, and notes what the check cost", async () => {
    const { deps, saved, consumed } = world()
    const read = vi.fn<DocumentReader["read"]>(async (_request, spent) => {
      spent?.("deepseek-flash", { prompt: 1000, completion: 10, cached: 0 }, true)
      throw new DocumentReaderUnavailable("caído")
    })
    deps.reader = async () => ({ read })

    await expect(build(deps)).rejects.toThrow("caído")
    expect(read).toHaveBeenCalledTimes(1)
    expect(saved).toEqual([])
    expect(consumed).toEqual([expect.objectContaining({ use: "documento", usage: { prompt: 1000, completion: 10, cached: 0 } })])
  })

  it("does nothing without a reader, or when the document is gone, has another file, has its index or has no PDF yet", async () => {
    const off = world()
    off.deps.reader = async () => null
    await build(off.deps)
    expect(off.deps.file).not.toHaveBeenCalled()

    for (const source of [null, { originalId: "o-2" }, { indexed: true }]) {
      const { deps, asked, saved } = world(undefined, source)
      await build(deps)
      expect(asked).toEqual([])
      expect(saved).toEqual([])
    }
  })

  it("saves nothing when the file is replaced while the index is being built", async () => {
    const { deps, saved, state } = world()
    state.current = "o-2"
    await build(deps)
    expect(saved).toEqual([])
  })
})

describe("the job that builds the index", () => {
  it("runs on its own queue, twice at most, tied to the document and its file", async () => {
    const { deps, saved } = world()
    const job = createSupportDocumentOutlineJob(() => deps)

    expect(job).toMatchObject({ name: "BuildSupportDocumentOutlineJob", queue: "fichas", tries: 2, backoff: [60], runsOnce: true })
    expect(job.uniqueId!({ documentId: "d-1", originalId: "o-1" })).toBe("d-1:o-1")
    await job.handle({ documentId: "d-1", originalId: "o-1" }, { attempt: 1, jobId: "j-1", signal: new AbortController().signal })
    expect(saved).toHaveLength(1)
    await job.failed!({ documentId: "d-1", originalId: "o-1" }, new Error("sin respuesta"))
    expect(deps.warn).toHaveBeenCalledWith("No se pudo armar el índice del documento de apoyo.", { documento_apoyo_id: "d-1", error: "sin respuesta" })
  })
})

describe("queueing the index of the documents that lack one", () => {
  const missing: MissingOutline[] = ["1", "2", "3"].map((id) => ({ documentId: `d-${id}`, originalId: `o-${id}` }))

  it("queues every document the store lists as missing and counts the ones that could not be queued", async () => {
    const queued: string[] = []
    const warn = vi.fn()
    const report = await queueMissingOutlines({
      store: { missing: async () => missing },
      reader: world().deps.reader,
      dispatch: async (documentId, originalId) => {
        if (documentId === "d-2") throw new Error("Redis no responde")
        queued.push(`${documentId}:${originalId}`)
      },
      warn,
    })

    expect(queued).toEqual(["d-1:o-1", "d-3:o-3"])
    expect(report).toEqual({ available: true, pending: 3, dispatched: 2, failed: 1 })
    expect(warn).toHaveBeenCalledWith("No se pudo encolar el índice del documento de apoyo.", { documento_apoyo_id: "d-2", error: "Redis no responde" })
  })

  it("queues nothing without a reader, and says how many are missing", async () => {
    const dispatch = vi.fn()
    expect(await queueMissingOutlines({ store: { missing: async () => missing }, reader: async () => null, dispatch, warn: vi.fn() })).toEqual({ available: false, pending: 3, dispatched: 0, failed: 0 })
    expect(dispatch).not.toHaveBeenCalled()
  })
})
