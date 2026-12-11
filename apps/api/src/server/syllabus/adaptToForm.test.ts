// @vitest-environment node
import { describe, expect, it } from "vitest"
import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import { InProgressWork } from "./inProgressWork"

const SYLLABUS = "0195e7a0-0000-7000-8000-000000000101"
const FRESH = "0195e7a0-0000-7000-8000-000000000102"
const question = (clave: string, rest: Record<string, unknown>) => ({ clave, nombre: clave, obligatoria: true, ia_puede_leer: false, ...rest })
const FORM = {
  secciones: [{ clave: "datos", titulo: "Datos", preguntas: [question("tema", { tipo: "corta" }), question("color", { tipo: "opciones", ajustes: { opciones: ["Rojo", "Azul"] } }), question("resumen", { tipo: "parrafo" })] }],
}
const summary = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Un curso" }] }] }

async function adapted(stored: Record<string, unknown>, state = "borrador", started = true) {
  const answers = new Map<string, Record<string, unknown>>([
    [SYLLABUS, stored],
    [FRESH, { resumen: summary }],
  ])
  const statements: { text: string; values: unknown[] }[] = []
  const run = async (query: TemplateStringsArray | Prisma.Sql, ...given: unknown[]) => {
    const { text: sql, values } = query instanceof Prisma.Sql ? query : Prisma.sql(query, ...given)
    const text = sql.replace(/\s+/g, " ").trim()
    statements.push({ text, values })
    if (text.startsWith("select formulario_plantilla")) return [{ form: JSON.stringify(FORM) }]
    if (text.startsWith("select silabos.respuestas_silabo")) return [{ answers: JSON.stringify(answers.get(values[0] as string)) }]
    if (text.startsWith("update silabos set respuestas_silabo")) answers.set(values[1] as string, JSON.parse(values[0] as string))
    return []
  }
  const work = new InProgressWork({ $queryRaw: run, $executeRaw: run } as unknown as Db, () => {})
  const restarted: string[] = []
  work.restartSyllabus = async ({ id }) => (restarted.push(id), FRESH)
  await work.adaptToTemplate({ id: SYLLABUS, convocationId: "c", parallelId: "p", state, context: {}, started, version: 3 })
  return { answers, restarted, statements }
}

describe("al reanudar, un sílabo se adapta al formulario vigente", () => {
  it("conserva las respuestas que el formulario todavía acepta y quita las demás", async () => {
    const { answers } = await adapted({ tema: "Redes", color: "Verde", resumen: summary, retirada: "Algo" })

    expect(answers.get(SYLLABUS)).toEqual({ tema: "Redes", resumen: summary })
  })

  it("un borrador sigue en borrador con una versión más, sin tocar las tablas anteriores", async () => {
    const { statements, restarted } = await adapted({ tema: "Redes" })

    const update = statements.find(({ text }) => text.startsWith("update silabos set estado_silabo"))!
    expect(update.values.slice(0, 2)).toEqual(["borrador", 4])
    expect(restarted).toEqual([])
    expect(statements.filter(({ text }) => /valores_campo|definiciones_campo/.test(text))).toEqual([])
  })

  it.each(["en_revision", "correccion_solicitada", "aprobado"])("uno en estado «%s» pierde sus revisiones y vuelve a borrador", async (state) => {
    const { statements, answers } = await adapted({ tema: "Redes" }, state)

    expect(statements.find(({ text }) => text.startsWith("update silabos set estado_silabo"))!.values[0]).toBe("borrador")
    expect(statements.some(({ text }) => text.startsWith("delete from firmas_silabo"))).toBe(true)
    expect(answers.get(SYLLABUS)).toEqual({ tema: "Redes" })
  })

  it("uno que nadie abrió se rehace y conserva lo que ya tenía", async () => {
    const { answers, restarted } = await adapted({ tema: "Redes", retirada: "Algo" }, "sin_iniciar", false)

    expect(restarted).toEqual([SYLLABUS])
    expect(answers.get(FRESH)).toEqual({ tema: "Redes", resumen: summary })
  })
})
