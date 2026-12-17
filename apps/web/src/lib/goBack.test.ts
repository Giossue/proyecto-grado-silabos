import { afterEach, describe, expect, it, vi } from "vitest"
import { goBack, trackNavigation } from "@/lib/goBack"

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
})
