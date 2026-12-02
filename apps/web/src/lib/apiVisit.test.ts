import { beforeEach, describe, expect, it, vi } from "vitest"
import { ApiError, api } from "@/api/client"
import { apiRouter, visitApi } from "@/lib/apiVisit"
import { answerPurge } from "@/lib/purgeNotice"
import { purgeQuestion } from "@/state/shellDialogs"

vi.mock("@/api/client", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/api/client")>()), api: vi.fn() }))
vi.mock("@/lib/toast", () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() } }))

describe("apiRouter before visit", () => {
  beforeEach(() => vi.mocked(api).mockReset())

  it("permite cancelar una visita antes de realizar la petición", async () => {
    const onFinish = vi.fn()
    const stop = apiRouter.on("before", (event) => {
      expect(event.detail.visit.method).toBe("GET")
      expect(event.detail.visit.url).toBe("/ruta-protegida")
      event.preventDefault()
    })

    await visitApi("/ruta-protegida", { onFinish })
    stop()

    expect(onFinish).toHaveBeenCalledOnce()
    expect(api).not.toHaveBeenCalled()
  })
})

const settle = async (): Promise<void> => {
  for (let round = 0; round < 5; round += 1) await Promise.resolve()
}

describe("visitApi purge confirmation", () => {
  beforeEach(async () => {
    vi.mocked(api).mockReset()
    while (purgeQuestion.value) {
      answerPurge(false)
      await settle()
    }
  })

  const purgeRequest = () => new ApiError("Confirme", 422, { purge_required: ["Este cambio devolverá 1 sílabo a borrador"], purge_count: ["1"] })

  it("asks first and resends with confirm_purge only after «Continuar», without reporting an error", async () => {
    vi.mocked(api).mockRejectedValueOnce(purgeRequest()).mockResolvedValueOnce({ message: "ok" })
    const onError = vi.fn()
    const onSuccess = vi.fn()
    const onFinish = vi.fn()

    const visiting = visitApi("/plantilla", { method: "PATCH", data: { name: "Nueva" }, onError, onSuccess, onFinish })
    await settle()
    expect(api).toHaveBeenCalledTimes(1)
    expect(purgeQuestion.value?.message).toBe("Este cambio devolverá 1 sílabo a borrador")
    answerPurge(true)
    await visiting

    expect(vi.mocked(api).mock.calls).toEqual([
      ["/plantilla", { method: "PATCH", body: JSON.stringify({ name: "Nueva" }) }],
      ["/plantilla", { method: "PATCH", body: JSON.stringify({ name: "Nueva", confirm_purge: true }) }],
    ])
    expect(onError).not.toHaveBeenCalled()
    expect(onSuccess).toHaveBeenCalledWith({ message: "ok" })
    expect(onFinish).toHaveBeenCalledOnce()
  })

  it("«Cancelar» sends nothing more and finishes without an error", async () => {
    vi.mocked(api).mockRejectedValueOnce(purgeRequest())
    const onError = vi.fn()
    const onSuccess = vi.fn()
    const onFinish = vi.fn()

    const visiting = visitApi("/plantilla", { method: "PATCH", data: { name: "Nueva" }, onError, onSuccess, onFinish })
    await settle()
    answerPurge(false)
    await visiting

    expect(api).toHaveBeenCalledTimes(1)
    expect(onError).not.toHaveBeenCalled()
    expect(onSuccess).not.toHaveBeenCalled()
    expect(onFinish).toHaveBeenCalledOnce()
  })

  it("reports the error when the confirmed resend still asks for a purge", async () => {
    vi.mocked(api).mockRejectedValueOnce(purgeRequest()).mockRejectedValueOnce(purgeRequest())
    const onError = vi.fn()

    const visiting = visitApi("/plantilla", { method: "PATCH", data: { name: "Nueva" }, onError })
    await settle()
    answerPurge(true)
    await visiting

    expect(api).toHaveBeenCalledTimes(2)
    expect(onError).toHaveBeenCalledOnce()
    expect(purgeQuestion.value).toBeNull()
  })
})
