// @vitest-environment node
import { describe, expect, it } from "vitest"
import type { PrismaService } from "../../prisma/prisma.service"
import { createAiReadPermissionStore } from "./readPermissionStore"

const TEMPLATE_ID = "01900000-0000-7000-8000-000000000001"
const question = (clave: string, ia_puede_leer: boolean) => ({ clave, nombre: clave, tipo: "corta", obligatoria: true, ia_puede_leer })

function database(form: unknown, oldKeys: string[]) {
  const written: unknown[] = []
  const db = {
    async $queryRaw(parts: TemplateStringsArray) {
      return parts.join("").includes("formulario_plantilla") ? [{ form: JSON.stringify(form) }] : oldKeys.map((key) => ({ key }))
    },
    async $executeRaw(parts: TemplateStringsArray, ...values: unknown[]) {
      if (parts.join("").includes("plantilla_silabo set formulario_plantilla")) written.push(JSON.parse(String((values[0] as { values: unknown[] }).values[0])))
      return 1
    },
    $transaction: (work: (tx: unknown) => Promise<unknown>) => work(db),
  }
  return { store: createAiReadPermissionStore(db as unknown as PrismaService), written }
}

const form = { secciones: [{ clave: "datos", titulo: "Datos", preguntas: [question("tema", true), question("nota", false)] }] }

describe("what the AI may read", () => {
  it("is what the form says, and the old field only while the form does not have the question", async () => {
    const { store } = database(form, ["nota", "antigua"])

    expect([...(await store.allowedKeys(TEMPLATE_ID))].sort()).toEqual(["antigua", "tema"])
  })

  it("changes in the form as soon as the switch is used, without touching the other questions", async () => {
    const { store, written } = database(form, [])

    await store.transaction((tx) => tx.save(TEMPLATE_ID, "tema", false))

    expect(written).toEqual([{ secciones: [{ clave: "datos", titulo: "Datos", preguntas: [question("tema", false), question("nota", false)] }] }])
  })

  it("leaves the form alone when it does not have the question", async () => {
    const { store, written } = database(form, [])

    await store.transaction((tx) => tx.save(TEMPLATE_ID, "antigua", true))

    expect(written).toEqual([])
  })
})
