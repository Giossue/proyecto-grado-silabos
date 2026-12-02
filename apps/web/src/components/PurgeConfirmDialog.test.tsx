import { fireEvent, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"
import { PurgeConfirmDialog } from "@/components/PurgeConfirmDialog"
import { answerPurge, askPurge } from "@/lib/purgeNotice"
import { purgeQuestion } from "@/state/shellDialogs"
import { flush, renderWithProviders } from "@/test/render"

const MESSAGE = "Este cambio elimina el sílabo de 1 paralelo con todo su contenido (borrador, revisiones y firmas)"

afterEach(async () => {
  while (purgeQuestion.value) {
    answerPurge(false)
    await flush()
  }
})

/** Wrapped so the async helper does not wait for the answer itself. */
const ask = async (): Promise<{ answer: Promise<boolean> }> => {
  renderWithProviders(<PurgeConfirmDialog />)
  await flush()
  const answer = askPurge(MESSAGE)
  await flush()
  return { answer }
}

describe("PurgeConfirmDialog", () => {
  it("does not show anything until a change asks", async () => {
    renderWithProviders(<PurgeConfirmDialog />)
    await flush()
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("shows what is lost, focuses «Cancelar» and continues only with «Continuar»", async () => {
    const { answer } = await ask()

    const dialog = screen.getByRole("dialog")
    expect(dialog.textContent).toContain("¿Continuar con este cambio?")
    expect(dialog.textContent).toContain(MESSAGE)
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancelar" }))

    fireEvent.click(screen.getByRole("button", { name: "Continuar" }))
    await flush()
    await expect(answer).resolves.toBe(true)
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("«Cancelar» answers no and closes", async () => {
    const { answer } = await ask()

    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }))
    await flush()
    await expect(answer).resolves.toBe(false)
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("closing with Escape counts as cancel", async () => {
    const { answer } = await ask()

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" })
    await flush()
    await expect(answer).resolves.toBe(false)
  })
})
