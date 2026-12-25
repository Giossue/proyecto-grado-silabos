import { fireEvent } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { recordActivity, remainingMs } from "@/lib/sessionActivity"
import { renderWithProviders } from "@/test/render"
import PdfViewerPage from "./page"

vi.mock("next/navigation", async () => import("@/test/nextNavigation"))

const KEY = "silabos:ultima-actividad"

describe("ventana del PDF", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.spyOn(window, "close").mockImplementation(() => undefined)
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    window.localStorage.clear()
  })

  it("leer el PDF mantiene abierta la sesión de quien lo abrió", () => {
    recordActivity("visor-1", Date.now(), true)
    renderWithProviders(<PdfViewerPage />)
    vi.advanceTimersByTime(60 * 60_000)
    fireEvent.pointerMove(document)
    expect(remainingMs("visor-1", 120)).toBe(120 * 60_000)
  })

  it("se cierra cuando la sesión termina, no con cada actividad", () => {
    recordActivity("visor-2", Date.now(), true)
    renderWithProviders(<PdfViewerPage />)
    window.localStorage.setItem(KEY, JSON.stringify({ session: "visor-2", at: Date.now() + 1 }))
    window.dispatchEvent(new StorageEvent("storage", { key: KEY }))
    expect(window.close).not.toHaveBeenCalled()
    window.localStorage.removeItem(KEY)
    window.dispatchEvent(new StorageEvent("storage", { key: KEY }))
    expect(window.close).toHaveBeenCalledTimes(1)
  })
})
