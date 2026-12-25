import { afterEach, describe, expect, it, vi } from "vitest"
import { cameFrom, goBack, trackNavigation } from "@/lib/goBack"

const router = () => ({ back: vi.fn(), push: vi.fn() })

describe("goBack", () => {
  afterEach(() => trackNavigation("/", null))

  it("vuelve a la lista tal como estaba, con su pestaña y filtros", () => {
    trackNavigation("/coordinacion/revision/cola/r-1", "/coordinacion/revision/cola?tab=seguimiento&search=alg")
    const target = router()

    goBack(target, "/coordinacion/revision/cola")

    expect(target.back).toHaveBeenCalled()
    expect(target.push).not.toHaveBeenCalled()
  })

  it("reconoce la lista aunque su dirección lleve parámetros", () => {
    trackNavigation("/coordinacion/proyecto-carrera/banco-de-opciones/sw-9/m-2", "/coordinacion/proyecto-carrera/banco-de-opciones?malla=sw-9")
    const target = router()

    goBack(target, "/coordinacion/proyecto-carrera/banco-de-opciones?malla=sw-9")

    expect(target.back).toHaveBeenCalled()
    expect(target.push).not.toHaveBeenCalled()
  })

  it("sin historial de la lista, va a la lista", () => {
    trackNavigation("/coordinacion/revision/cola/r-1", "/coordinacion/revision/cola/otra-revision")
    const target = router()

    goBack(target, "/coordinacion/revision/cola")

    expect(target.push).toHaveBeenCalledWith("/coordinacion/revision/cola")
    expect(target.back).not.toHaveBeenCalled()
  })

  it("si se abrió la pantalla directo, va a la lista", () => {
    trackNavigation("/coordinacion/revision/cola/r-1", null)
    const target = router()

    goBack(target, "/coordinacion/revision/cola")

    expect(target.push).toHaveBeenCalledWith("/coordinacion/revision/cola")
  })

  it("sabe si se llegó desde una lista, aunque su dirección lleve parámetros", () => {
    trackNavigation("/docente/mis-silabos/s1", "/docente/historial?period=2026")

    expect(cameFrom("/docente/historial")).toBe(true)
    expect(cameFrom("/docente/mis-silabos")).toBe(false)
  })
})
