import { renderHook } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { useUndoToast } from "@/composables/useUndoToast"
import { toast } from "@/lib/toast"

vi.mock("@/lib/toast", () => ({ toast: { undo: vi.fn(() => "aviso-1"), dismiss: vi.fn() } }))

describe("«Deshacer» al quitar una fila", () => {
  it("se retira al salir de la pregunta, para no devolver un valor viejo", () => {
    const { result, unmount } = renderHook(() => useUndoToast())
    const undo = vi.fn()
    result.current("Fila quitada", undo)
    expect(toast.undo).toHaveBeenCalledWith("Fila quitada", undo)
    expect(toast.dismiss).not.toHaveBeenCalled()
    unmount()
    expect(toast.dismiss).toHaveBeenCalledWith("aviso-1")
  })
})
