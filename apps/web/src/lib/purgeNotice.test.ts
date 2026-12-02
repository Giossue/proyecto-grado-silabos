import { afterEach, describe, expect, it } from "vitest"
import { answerPurge, askPurge, isPurgeCancelled, PurgeCancelled } from "@/lib/purgeNotice"
import { purgeQuestion } from "@/state/shellDialogs"

const settle = async (): Promise<void> => {
  for (let round = 0; round < 5; round += 1) await Promise.resolve()
}

afterEach(async () => {
  while (purgeQuestion.value) {
    answerPurge(false)
    await settle()
  }
})

describe("askPurge", () => {
  it("shows the server message and resolves true only after «Continuar»", async () => {
    let answer: boolean | undefined
    void askPurge("Este cambio devolverá 1 sílabo a borrador").then((value) => (answer = value))
    await settle()

    expect(purgeQuestion.value?.message).toBe("Este cambio devolverá 1 sílabo a borrador")
    expect(answer).toBeUndefined()

    answerPurge(true)
    await settle()
    expect(answer).toBe(true)
    expect(purgeQuestion.value).toBeNull()
  })

  it("resolves false when the person cancels", async () => {
    const answer = askPurge("Se borrará el borrador del docente anterior")
    await settle()
    answerPurge(false)

    await expect(answer).resolves.toBe(false)
    expect(purgeQuestion.value).toBeNull()
  })

  it("asks one question at a time: a second one waits until the first is answered", async () => {
    const first = askPurge("Primera pregunta")
    const second = askPurge("Segunda pregunta")
    await settle()
    expect(purgeQuestion.value?.message).toBe("Primera pregunta")

    answerPurge(true)
    await expect(first).resolves.toBe(true)
    await settle()
    expect(purgeQuestion.value?.message).toBe("Segunda pregunta")

    answerPurge(false)
    await expect(second).resolves.toBe(false)
    expect(purgeQuestion.value).toBeNull()
  })

  it("answering with nothing pending does nothing", () => {
    expect(() => answerPurge(true)).not.toThrow()
    expect(purgeQuestion.value).toBeNull()
  })

  it("isPurgeCancelled recognizes only the cancellation", () => {
    expect(isPurgeCancelled(new PurgeCancelled())).toBe(true)
    expect(isPurgeCancelled(new Error("No se pudo guardar"))).toBe(false)
    expect(isPurgeCancelled(undefined)).toBe(false)
  })
})
