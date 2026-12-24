// @vitest-environment node
import { describe, expect, it, vi } from "vitest"
import { DocumentReaderCut, DocumentReaderUnavailable, type ReadRequest } from "../ai/documentReader"
import type { AiUsage } from "../ai/gateway"
import { buildSupportDocumentOutline, OUTLINE_OUTPUT, passesOf, queueMissingOutlines, type DocumentOutline, type MissingOutline, type OutlineSource, type SupportDocumentOutlineDeps } from "./supportDocumentOutline"
import { createSupportDocumentOutlineJob } from "./supportDocumentOutlineJob"

const section = (titulo: string, desde: number, hasta: number, resumen = `Resumen de ${titulo}.`) => ({ titulo, desde, hasta, resumen })
const fact = (dato: string, pagina: number, ...asignaturas: string[]) => ({ dato, pagina, ...(asignaturas.length === 0 ? {} : { asignaturas }) })
const written = (outline: object) => JSON.stringify({ datos: [], ...outline })
const PDF = Buffer.from("%PDF")

function world(answer: string | Error = written({ resumen: "Reglas de las prácticas.", secciones: [section("Capítulo 1", 1, 3)] }), source: Partial<OutlineSource> | null = {}) {
  const state = { current: "o-1" }
  const saved: { documentId: string; originalId: string; outline: DocumentOutline }[] = []
  const asked: ReadRequest[] = []
  const found: OutlineSource | null = source === null ? null : { originalId: "o-1", title: "Reglamento de prácticas", indexed: false, pdf: { fileId: "v-1", disk: "s3", path: "a/b.pdf" }, ...source }
  const deps: SupportDocumentOutlineDeps = {
    store: {
      source: async () => found,
      saveOutline: async (documentId, originalId, outline) => {
        if (originalId !== state.current) return false
        saved.push({ documentId, originalId, outline })
        return true
      },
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
    file: vi.fn(async () => PDF),
    pageCount: async () => 9,
    now: () => Date.UTC(2026, 11, 24, 15),
    warn: vi.fn(),
  }
  return { deps, saved, asked, state }
}

const build = (deps: SupportDocumentOutlineDeps) => buildSupportDocumentOutline("d-1", "o-1", deps)

describe("building the card of a support document", () => {
  it("asks the chosen reader for the card of the whole PDF and saves its summary, facts and sections for that file, with what it cost", async () => {
    const { deps, saved, asked } = world("Aquí está:\n```json\n" + written({ resumen: " Regula las\nprácticas. ", datos: [fact(" Nota mínima:\n7 sobre 10 ", 8), fact("Asistencia: 75 %", 2)], secciones: [section("Capítulo 2", 4, 9), section("Capítulo 1", 1, 3)] }) + "\n```")

    await build(deps)

    expect(deps.file).toHaveBeenCalledWith("s3", "a/b.pdf")
    expect(asked).toHaveLength(1)
    expect(asked[0].documents).toEqual([{ number: 1, title: "Reglamento de prácticas", fileId: "v-1", pdf: PDF }])
    expect(asked[0].question).toContain("9 páginas")
    expect(asked[0].question).toContain("solo con un objeto JSON")
    expect(asked[0]).toMatchObject({ json: true, output: OUTLINE_OUTPUT })
    expect(asked[0].question).not.toContain("Esta vez pon solo")
    expect(saved).toEqual([{ documentId: "d-1", originalId: "o-1", outline: { resumen: "Regula las prácticas.", datos: [fact("Nota mínima: 7 sobre 10", 8), fact("Asistencia: 75 %", 2)], secciones: [section("Capítulo 1", 1, 3), section("Capítulo 2", 4, 9)], costo_usd: 0.03 } }])
  })

  it("drops malformed sections and those outside the document, and keeps at most eighty", async () => {
    const good = Array.from({ length: 90 }, (_, index) => section(`S${index}`, 1, 1))
    const { deps, saved } = world(written({ resumen: "x".repeat(400), secciones: [section("Fuera", 5, 10), section("Al revés", 4, 2), section("Cero", 0, 1), section(" ", 1, 1), section("t".repeat(151), 1, 1), { titulo: "Sin páginas", resumen: "" }, 5, ...good] }))

    await build(deps)

    expect(saved[0].outline.secciones).toHaveLength(80)
    expect(saved[0].outline.secciones[0].titulo).toBe("S0")
    expect(saved[0].outline.resumen).toHaveLength(300)
  })

  it("keeps which subjects a fact is about, whole tables included, and treats one without usable names as general", async () => {
    const table = Array.from({ length: 90 }, (_, index) => fact(`Contenido ${index}`, 3, `Materia ${index}`))
    const { deps, saved } = world(written({ resumen: "x", secciones: [], datos: [{ dato: "Habilidad: Adaptabilidad", pagina: 3, asignaturas: [" Cálculo\nI ", "", 7] }, { dato: "General", pagina: 1, asignaturas: [] }, ...table] }))

    await build(deps)

    expect(saved[0].outline.datos.slice(0, 2)).toEqual([fact("Habilidad: Adaptabilidad", 3, "Cálculo I"), fact("General", 1)])
    expect(saved[0].outline.datos).toHaveLength(92)
  })

  it("drops malformed facts and those outside the document, cuts the long ones and keeps at most forty general ones", async () => {
    const good = Array.from({ length: 70 }, (_, index) => fact(`Dato ${index}`, 1))
    const { deps, saved } = world(written({ resumen: "x", secciones: [], datos: [fact("Fuera", 10), fact("Cero", 0), fact(" ", 1), { dato: "Sin página" }, 5, fact("d".repeat(700), 1), ...good] }))

    await build(deps)

    expect(saved[0].outline.datos).toHaveLength(40)
    expect(saved[0].outline.datos[0].dato).toHaveLength(600)
    expect(saved[0].outline.datos[1]).toEqual(fact("Dato 0", 1))
  })

  it("fails, so the job tries again, when the answer has no usable index or the reader does not answer", async () => {
    for (const answer of ["No puedo.", "{roto", "[]", written({ resumen: "", secciones: [] }), new Error("caído")]) {
      const { deps, saved } = world(answer)
      await expect(build(deps), String(answer)).rejects.toThrow()
      expect(saved).toEqual([])
    }
  })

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

  it("asks again without the data by subject when the card comes broken, or cut in a short document, and adds up what both cost", async () => {
    for (const first of [new DocumentReaderCut(), "{\"resumen\": \"a medias"]) {
      const { deps, saved, questions } = reading(8, () => (questions.length > 1 ? written({ resumen: "Reglas.", datos: [fact("Asistencia: 70 %", 2)], secciones: [] }) : first))

      await build(deps)

      expect(questions).toHaveLength(2)
      expect(questions[0]).toContain("Pasa completas las tablas por asignatura")
      expect(questions[1]).not.toContain("asignaturas\"")
      expect(questions[1]).toContain("Deja fuera los datos que valen solo para algunas asignaturas")
      expect(saved[0].outline).toEqual({ resumen: "Reglas.", datos: [fact("Asistencia: 70 %", 2)], secciones: [], costo_usd: 0.06 })
    }
  })

  it("splits the pages in two when the card comes cut, and joins both halves without losing the data by subject", async () => {
    const { deps, saved, questions } = reading(30, (pages) => {
      if (pages === "todo") return new DocumentReaderCut()
      return written({ resumen: "Proyecto.", datos: [fact(`Desde ${pages[0]}`, pages[0], "Cálculo I"), fact("De otra parte", pages[0] === 1 ? 30 : 1)], secciones: [section(`Parte ${pages[0]}`, pages[0], pages[1])] })
    })

    await build(deps)

    expect(questions.map(pagesAsked)).toEqual(["todo", [1, 15], [16, 30]])
    expect(saved[0].outline).toEqual({ resumen: "Proyecto.", datos: [fact("Desde 1", 1, "Cálculo I"), fact("Desde 16", 16, "Cálculo I")], secciones: [section("Parte 1", 1, 15), section("Parte 16", 16, 30)], costo_usd: 0.09 })
  })

  it("never asks more than five times for the same pages, however many times it comes cut", async () => {
    const { deps, questions } = reading(40, () => new DocumentReaderCut())

    await expect(build(deps)).rejects.toThrow("ficha válida")

    expect(questions.map((question) => [pagesAsked(question), question.includes("Deja fuera los datos que valen solo")])).toEqual([["todo", false], [[1, 20], false], [[1, 20], true], [[21, 40], false], [[21, 40], true]])
  })

  it("reads a long document in batches of pages that share the space of the card", async () => {
    expect([1, 40, 41, 100].map((pages) => passesOf(pages).map(({ from, to }) => `${from}-${to}`))).toEqual([["1-1"], ["1-40"], ["1-21", "22-41"], ["1-34", "35-68", "69-100"]])

    const { deps, saved, questions } = reading(100, (pages) => written({ resumen: `Desde ${pages[0]}`, datos: Array.from({ length: 50 }, (_, index) => fact(`Dato ${pages[0]}-${index}`, Number(pages[0]))), secciones: [] }))
    await build(deps)

    expect(questions.map(pagesAsked)).toEqual([[1, 34], [35, 68], [69, 100]])
    expect(questions[0]).toContain("son como mucho 20.")
    expect(saved[0].outline.resumen).toBe("Desde 1")
    expect(saved[0].outline.datos).toHaveLength(60)
    expect(new Set(saved[0].outline.datos.map(({ pagina }) => pagina))).toEqual(new Set([1, 35, 69]))
  })

  it("keeps the rest of the card when one part cannot be built, however it fails after being paid, and says which", async () => {
    for (const failure of ["{roto", new DocumentReaderUnavailable("vacía"), new DocumentReaderCut()]) {
      const { deps, saved } = reading(45, (pages) => (pages[0] === 1 ? written({ resumen: "Proyecto.", datos: [fact("Uno", 1)], secciones: [] }) : failure))

      await build(deps)

      expect(saved[0].outline.datos).toEqual([fact("Uno", 1)])
      expect(vi.mocked(deps.warn).mock.lastCall).toEqual([expect.stringContaining("no se pudo armar"), { documento_apoyo_id: "d-1", paginas: expect.stringMatching(/-45$/) }])
    }
  })

  it("keeps a chapter that crosses two batches, whole and only once", async () => {
    const { deps, saved } = reading(60, (pages) =>
      written({ resumen: "Proyecto.", datos: [], secciones: pages[0] === 1 ? [section("Uno", 1, 25), section("Dos", 26, 40)] : [section("Dos", 31, 40), section("Dos", 26, 40), section("Tres", 41, 60), section("Fuera", 50, 61)] }),
    )

    await build(deps)

    expect(saved[0].outline.secciones).toEqual([section("Uno", 1, 25), section("Dos", 26, 40), section("Tres", 41, 60)])
  })

  it("does not ask twice when the reader is down, because nothing was read or paid", async () => {
    const { deps } = world()
    const read = vi.fn(async () => Promise.reject(new DocumentReaderUnavailable("caído")))
    deps.reader = async () => ({ read })

    await expect(build(deps)).rejects.toThrow("caído")
    expect(read).toHaveBeenCalledTimes(1)
  })

  it("does nothing without a reader, or when the document is gone, has another file, has its index or has no PDF yet", async () => {
    const off = world()
    off.deps.reader = async () => null
    await build(off.deps)
    expect(off.deps.file).not.toHaveBeenCalled()

    for (const source of [null, { originalId: "o-2" }, { indexed: true }, { pdf: null }]) {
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
