// @vitest-environment node
import { describe, expect, it } from "vitest"
import { Prisma } from "../../generated/prisma/client"
import type { Db } from "../../prisma/db"
import { InProgressWork } from "./inProgressWork"
import type { SyllabusImpact } from "./templateImpact"

const SYLLABUS = "0195e7a0-0000-7000-8000-000000000201"
const NOW = 1_800_000_000
const SETTLED = ["silabo.enviado", "silabo.reenviado_coordinacion", "coordinacion.aprobado", "silabo.pendiente_firma"]

async function applied(state: string, impact: SyllabusImpact) {
  const statements: { text: string; values: unknown[] }[] = []
  const run = async (query: TemplateStringsArray | Prisma.Sql, ...given: unknown[]) => {
    const { text, values } = query instanceof Prisma.Sql ? query : Prisma.sql(query, ...given)
    statements.push({ text: text.replace(/\s+/g, " ").trim(), values })
    return []
  }
  const work = new InProgressWork({ $queryRaw: run, $executeRaw: run } as unknown as Db, () => {}, { now: NOW } as never)
  await work.applyTemplateImpact({ id: SYLLABUS, convocationId: "c", parallelId: "p", state, context: {}, started: true, version: 3 }, impact)
  return statements
}

const trimmed: SyllabusImpact = { affected: true, lost: true, lostQuestions: ["Vieja"], corrected: [], backToDraft: false, moved: false, answers: { tema: "Redes" } }
const UNTOUCHED: SyllabusImpact = { affected: false, lost: false, lostQuestions: [], corrected: [], backToDraft: false, moved: false, answers: { tema: "Redes", vieja: "x" } }

describe("al aplicar un cambio del formulario a un sílabo", () => {
  it("uno no afectado queda intacto: ni respuestas, ni versión, ni estado", async () => {
    for (const state of ["sin_iniciar", "borrador", "en_revision", "correccion_solicitada", "aprobado"]) {
      expect(await applied(state, UNTOUCHED)).toEqual([])
    }
  })

  it.each(["sin_iniciar", "borrador", "correccion_solicitada"])("uno «%s» afectado guarda las respuestas aceptadas y sigue en su estado, con el mismo id", async (state) => {
    const statements = await applied(state, trimmed)

    expect(statements.map(({ text }) => text.split(/ where | \(/)[0])).toEqual([
      "insert into versiones_silabo",
      "delete from versiones_silabo breve",
      "update silabos set respuestas_silabo = $1::jsonb",
      "update silabos set estado_silabo = $1, version_borrador = $2",
    ])
    expect(statements[0]!.values).toEqual(expect.arrayContaining(["cambio_plantilla", SYLLABUS]))
    expect(statements[2]!.values).toEqual([JSON.stringify({ tema: "Redes" }), SYLLABUS])
    expect(statements[3]!.values).toEqual([state, 4, SYLLABUS])
  })

  it("uno que no pierde nada pero cambia de forma se guarda sin copia ni cambio de estado", async () => {
    const statements = await applied("borrador", { ...UNTOUCHED, moved: true, answers: { tema: "Redes" } })

    expect(statements.map(({ text }) => text.split(" where ")[0])).toEqual(["update silabos set respuestas_silabo = $1::jsonb", "update silabos set estado_silabo = $1, version_borrador = $2"])
    expect(statements[1]!.values).toEqual(["borrador", 4, SYLLABUS])
  })

  it("uno con una errata corregida en la opción elegida guarda antes una copia, aunque no pierda nada", async () => {
    const statements = await applied("borrador", { ...UNTOUCHED, corrected: [{ clave: "campus", before: "Alpachca", now: "Alpachaca" }], moved: true, answers: { campus: "Alpachaca" } })

    expect(statements[0]!.text).toMatch(/^insert into versiones_silabo/)
    expect(statements.at(-1)!.values).toEqual(["borrador", 4, SYLLABUS])
  })

  it.each(["en_revision", "aprobado"])("uno «%s» afectado vuelve a borrador con una versión más, conserva su historial y solo pierde los avisos que ya no son ciertos", async (state) => {
    const statements = await applied(state, { ...trimmed, backToDraft: true })

    expect(statements.find(({ text }) => text.startsWith("update silabos set estado_silabo"))!.values).toEqual(["borrador", 4, SYLLABUS])
    const others = statements.filter(({ text }) => !/^(update silabos|insert into versiones_silabo|delete from versiones_silabo)/.test(text))
    expect(others.map(({ text }) => text.split(" where ")[0])).toEqual([
      "SET LOCAL app.reinicio_institucional = 'on'",
      "delete from notificaciones",
      "SET LOCAL app.reinicio_institucional = 'off'",
    ])
    expect(others[1]!.values).toEqual([SYLLABUS, ...SETTLED, SYLLABUS])
  })
})
