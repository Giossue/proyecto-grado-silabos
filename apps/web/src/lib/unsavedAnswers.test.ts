import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { stableJson } from "@/lib/stableJson"
import { forgetOldUnsavedAnswers, forgetUnsavedAnswers, hasUnsavedAnswers, unsavedAnswers } from "@/lib/unsavedAnswers"

const held = (answer: unknown, base: unknown = null) => ({ label: "Objetivo", answer, base: stableJson(base), sent: 0 })

describe("respuestas sin guardar en el equipo", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-12-25T10:00:00Z") })
    window.localStorage.clear()
  })
  afterEach(() => {
    vi.useRealTimers()
    window.localStorage.clear()
  })

  it("van separadas por persona y por sílabo", () => {
    unsavedAnswers("ana", "s1").keep("objetivo", held("Texto"))
    expect(unsavedAnswers("ana", "s2").all()).toEqual({})
    expect(unsavedAnswers("beto", "s1").all()).toEqual({})
    expect(hasUnsavedAnswers("ana")).toBe(true)
    expect(hasUnsavedAnswers("beto")).toBe(false)
  })

  it("no guarda lo que volvió a quedar como estaba en el servidor", () => {
    const own = unsavedAnswers("ana", "s1")
    own.keep("objetivo", held("Nuevo", "Antes"))
    own.keep("objetivo", held("Antes", "Antes"))
    expect(window.localStorage.length).toBe(0)
  })

  it("al confirmarse un guardado olvida lo guardado, no lo que se siguió escribiendo", () => {
    const own = unsavedAnswers("ana", "s1")
    own.keep("objetivo", held({ b: 1, a: 2 }))
    own.settle("objetivo", { a: 2, b: 1 })
    expect(own.all()).toEqual({})

    own.keep("objetivo", held("Uno dos"))
    own.settle("objetivo", "Uno")
    expect(own.all().objetivo).toMatchObject({ answer: "Uno dos", base: stableJson("Uno") })
  })

  it("recuerda lo que se mandó sin recibir respuesta mientras se sigue escribiendo, y lo olvida al confirmarse", () => {
    const own = unsavedAnswers("ana", "s1")
    own.keep("objetivo", held("Uno", "Antes"))
    own.trying("objetivo", "Uno")
    own.trying("objetivo", "Uno")
    own.keep("objetivo", held("Uno dos", "Antes"))
    expect(own.all().objetivo).toMatchObject({ answer: "Uno dos", base: stableJson("Antes"), tried: [stableJson("Uno")] })

    own.keep("objetivo", held("Antes", "Antes"))
    expect(own.all().objetivo).toMatchObject({ answer: "Antes", tried: [stableJson("Uno")] })
    own.settle("objetivo", "Otra cosa")
    expect(own.all().objetivo).not.toHaveProperty("tried")
  })

  it("al cerrar sesión se borra solo lo de esa persona, y lo de hace más de 60 días se olvida", () => {
    unsavedAnswers("ana", "s1").keep("objetivo", held("De Ana"))
    unsavedAnswers("beto", "s1").keep("objetivo", held("De Beto"))
    forgetUnsavedAnswers("ana")
    expect(hasUnsavedAnswers("ana")).toBe(false)
    expect(hasUnsavedAnswers("beto")).toBe(true)

    vi.setSystemTime(new Date("2027-02-20T10:00:00Z"))
    forgetOldUnsavedAnswers()
    expect(hasUnsavedAnswers("beto")).toBe(true)
    vi.setSystemTime(new Date("2027-02-24T10:00:00Z"))
    forgetOldUnsavedAnswers()
    expect(hasUnsavedAnswers("beto")).toBe(false)
  })

  it("un contenido dañado se lee como vacío", () => {
    window.localStorage.setItem("silabos-sin-guardar:ana:s1", "{no es json")
    expect(unsavedAnswers("ana", "s1").all()).toEqual({})
    window.localStorage.setItem("silabos-sin-guardar:ana:s1", JSON.stringify({ objetivo: { answer: "sin fecha" } }))
    expect(unsavedAnswers("ana", "s1").all()).toEqual({})
  })
})
