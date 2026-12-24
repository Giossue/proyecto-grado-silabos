import { render } from "@testing-library/react"
import { lazy, Suspense } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { AssistantGuard } from "@/components/domain/ai/AssistantGuard"
import { flush } from "@/test/render"

describe("AssistantGuard", () => {
  beforeEach(() => void vi.spyOn(console, "error").mockImplementation(() => undefined))
  afterEach(() => vi.restoreAllMocks())

  it("si el asistente no se descarga, avisa y el resto de la pantalla sigue", async () => {
    const onFailure = vi.fn()
    const Missing = lazy<() => null>(() => Promise.reject(new Error("sin red")))
    const { container } = render(
      <main>
        Sílabo
        <AssistantGuard onFailure={onFailure}>
          <Suspense>
            <Missing />
          </Suspense>
        </AssistantGuard>
      </main>,
    )
    await flush()

    expect(container.textContent).toBe("Sílabo")
    expect(onFailure).toHaveBeenCalledTimes(1)
  })
})
