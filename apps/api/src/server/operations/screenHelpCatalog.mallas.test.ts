// @vitest-environment node
import { describe, expect, it } from "vitest"
import catalog from "./screenHelpCatalog.json"

describe("screen help about choosing a malla", () => {
  it.each(["/coordinacion/malla", "/admin/facultades-y-carreras/carreras/:career/malla"] as const)("%s explains the list over the malla, also while editing", (path) => {
    for (const part of ["Se muestra una malla a la vez", "«Nueva malla»", "durante la edición", "los cambios sin guardar requieren confirmación"]) expect(catalog[path].content, part).toContain(part)
  })

  it.each(["/coordinacion/materias-asignaciones", "/admin/facultades-y-carreras/carreras/:career/materias-asignaciones"] as const)("%s explains the list, what switching clears and how a parallel is chosen", (path) => {
    for (const part of ["«Todas las mallas»", "permite seleccionar una", "Al cambiar de malla se restablecen la búsqueda, los filtros y la selección", "El paralelo se elige entre las letras disponibles", "«Otro»"]) {
      expect(catalog[path].content, part).toContain(part)
    }
  })

  it.each(["/coordinacion/proyecto-carrera/banco-de-opciones", "/admin/facultades-y-carreras/carreras/:career/proyecto-carrera"] as const)("%s explains the option bank, without mallas or «Llenar un campo»", (path) => {
    for (const part of ["banco de opciones", "«Nuevo grupo»", "Enter agrega cada una", "El lápiz de cada tarjeta", "los campos donde aparecen", "puede modificarlas después de insertarlas"]) expect(catalog[path].content, part).toContain(part)
    expect(catalog[path].content).not.toMatch(/Elija la malla|Llenar un campo/)
  })

  it("mentions the support documents only to Coordination", () => {
    expect(catalog["/coordinacion/proyecto-carrera/documentos-apoyo"].title).toBe("Documentos de apoyo")
    expect(catalog["/coordinacion/proyecto-carrera/banco-de-opciones"].content).not.toContain("apoyo")
    expect(catalog["/admin/facultades-y-carreras/carreras/:career/proyecto-carrera"].content).not.toContain("apoyo")
  })

  it.each(["/coordinacion/proyecto-carrera/banco-de-opciones", "/coordinacion/proyecto-carrera/documentos-apoyo", "/admin/facultades-y-carreras/carreras/:career/proyecto-carrera"] as const)("%s keeps its help short", (path) => {
    expect(catalog[path].content.length).toBeLessThan(400)
  })
})
