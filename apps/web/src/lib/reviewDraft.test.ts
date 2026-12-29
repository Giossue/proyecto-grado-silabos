import { act, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { forgetOldReviewDrafts, forgetReviewDrafts, hasReviewDrafts, reviewDraft, useReviewDraft } from "@/lib/reviewDraft"

const KEY = "silabos:comentarios-sin-enviar:ana:r1"
const read = (userId: string, revisionId: string) => renderHook(() => useReviewDraft(userId, revisionId)).result.current

describe("comentarios de una revisión sin enviar", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-12-29T10:00:00Z") })
    window.localStorage.clear()
  })
  afterEach(() => {
    vi.useRealTimers()
    window.localStorage.clear()
  })

  it("van separados por persona y por revisión", () => {
    reviewDraft("ana", "r1").comment("objetivo", "Precise")
    expect(read("ana", "r1").comments).toEqual([{ id: "objetivo", text: "Precise" }])
    expect(read("ana", "r2").comments).toEqual([])
    expect(read("beto", "r1").comments).toEqual([])
    expect([hasReviewDrafts("ana"), hasReviewDrafts("beto")]).toEqual([true, false])
  })

  it("la nota y los comentarios no se pisan, y sin nada escrito no queda nada en el equipo", () => {
    const own = reviewDraft("ana", "r1")
    own.comment("objetivo", "Precise")
    own.writeNote("Revise todo")
    own.uncomment("objetivo")
    expect(read("ana", "r1")).toMatchObject({ comments: [], note: "Revise todo" })
    own.writeNote("  ")
    expect(window.localStorage.length).toBe(0)
  })

  it("lo que se comenta en otra pestaña se suma y aparece aquí", () => {
    const { result } = renderHook(() => useReviewDraft("ana", "r1"))
    act(() => reviewDraft("ana", "r1").comment("objetivo", "Precise"))
    act(() => {
      window.localStorage.setItem(KEY, JSON.stringify({ comments: [...result.current.comments, { id: "unidades", text: "Falta" }], note: "", at: Date.now() }))
      window.dispatchEvent(new StorageEvent("storage", { key: KEY }))
    })
    expect(result.current.comments.map((comment) => comment.id)).toEqual(["objetivo", "unidades"])
    act(() => reviewDraft("ana", "r1").comment("metodo", "Amplíe"))
    expect(result.current.comments.map((comment) => comment.id)).toEqual(["objetivo", "unidades", "metodo"])
  })

  it("al cerrar sesión se borra solo lo de esa persona, y a los 60 días se olvida", () => {
    reviewDraft("ana", "r1").comment("objetivo", "De Ana")
    reviewDraft("beto", "r1").comment("objetivo", "De Beto")
    forgetReviewDrafts("ana")
    expect([hasReviewDrafts("ana"), hasReviewDrafts("beto")]).toEqual([false, true])

    vi.setSystemTime(new Date("2027-02-26T10:00:00Z"))
    forgetOldReviewDrafts()
    expect(hasReviewDrafts("beto")).toBe(true)
    vi.setSystemTime(new Date("2027-02-28T10:00:00Z"))
    forgetOldReviewDrafts()
    expect(hasReviewDrafts("beto")).toBe(false)
  })

  it.each(["{no es json", "null", "5", JSON.stringify({ comments: [{ id: 1 }, "x", null], note: 3 })])("un contenido dañado (%s) se lee como vacío", (raw) => {
    window.localStorage.setItem(KEY, raw)
    expect(read("ana", "r1")).toMatchObject({ comments: [], note: "" })
    expect(hasReviewDrafts("ana")).toBe(false)
  })

  it("si el navegador no deja guardar, queda en la pestaña y se sabe que está en riesgo", () => {
    const blocked = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("lleno", "QuotaExceededError")
    })
    const own = reviewDraft("ana", "r1")
    own.comment("objetivo", "Precise")
    expect(read("ana", "r1")).toMatchObject({ comments: [{ id: "objetivo", text: "Precise" }], atRisk: true })
    expect(hasReviewDrafts("ana")).toBe(true)

    blocked.mockRestore()
    own.comment("unidades", "Falta")
    expect(read("ana", "r1").atRisk).toBe(false)
    expect([read("ana", "r1").comments.length, window.localStorage.length]).toEqual([2, 1])
    forgetReviewDrafts("ana")
    expect(hasReviewDrafts("ana")).toBe(false)
  })
})
