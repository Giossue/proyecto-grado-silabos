import { beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError } from "@/api/client"
import { answerPurge, isPurgeCancelled } from "@/lib/purgeNotice"
import { getQueryClient } from "@/lib/queryClient"
import { withReplaceConfirmation } from "@/lib/replaceNotice"
import { purgeQuestion } from "@/state/shellDialogs"

const changed = () => new ApiError("Este grupo cambió en otra ventana.", 409, {}, { code: "cambio_simultaneo" })
const answer = async (confirmed: boolean): Promise<string> => {
  await vi.waitFor(() => expect(purgeQuestion.value).not.toBeNull())
  const { message } = purgeQuestion.value!
  answerPurge(confirmed)
  return message
}

describe("withReplaceConfirmation", () => {
  const send = vi.fn()
  beforeEach(() => void send.mockReset())

  it("si nadie más lo cambió, guarda sin preguntar", async () => {
    send.mockResolvedValue("ok")
    await expect(withReplaceConfirmation("v1", ["x"], send)).resolves.toBe("ok")
    expect(send.mock.calls).toEqual([[{ version: "v1" }]])
  })

  it("si cambió, pregunta y solo reemplaza al confirmar", async () => {
    send.mockRejectedValueOnce(changed()).mockResolvedValue("ok")
    const saved = withReplaceConfirmation("v1", ["x"], send)
    expect(await answer(true)).toBe("Este grupo cambió en otra ventana")
    await expect(saved).resolves.toBe("ok")
    expect(send.mock.calls).toEqual([[{ version: "v1" }], [{ reemplazar: true }]])
  })

  it("al cancelar no guarda nada y trae lo último para la próxima vez que se abra", async () => {
    const refreshed = vi.spyOn(getQueryClient(), "invalidateQueries")
    send.mockRejectedValue(changed())
    const saved = withReplaceConfirmation("v1", ["x"], send).catch((reason: unknown) => reason)
    await answer(false)
    expect(isPurgeCancelled(await saved)).toBe(true)
    expect(send).toHaveBeenCalledTimes(1)
    expect(refreshed).toHaveBeenCalledWith({ queryKey: ["x"] })
  })

  it("otro rechazo pasa sin preguntar", async () => {
    const other = new ApiError("Pierde campos", 409, {}, { option_bank: [] })
    send.mockRejectedValue(other)
    await expect(withReplaceConfirmation(undefined, ["x"], send)).rejects.toBe(other)
    expect(send.mock.calls).toEqual([[{}]])
  })
})
