import { describe, expect, it } from "vitest"
import { formFromSections } from "@/components/domain/configuration/templateFormJson"
import { sectionsFromForm } from "@/lib/templateSections"
import { templateFormSchema } from "@silabos/shared/schemas/templateForm"

const question = (clave: string, tipo: string, extra: Record<string, unknown> = {}) => ({ clave, nombre: clave, tipo, obligatoria: false, ...extra })
const formOf = (...preguntas: unknown[]) => templateFormSchema.parse({ secciones: [{ clave: "s", titulo: "S", ia_puede_leer: true, preguntas }] })

describe("Condiciones en el borrador del constructor", () => {
  it("una condición con varias reglas sobre número, texto y opciones vuelve idéntica al formulario", () => {
    const form = formOf(
      question("nota", "numero"),
      question("nombre", "corta"),
      question("color", "casillas", { ajustes: { opciones: ["Rojo", "Azul"] } }),
      question("extra", "corta", { condiciones: { union: "y", reglas: [{ pregunta: "nota", prueba: "mayor", valor: "7" }, { pregunta: "nombre", prueba: "contiene", valor: "ana" }, { pregunta: "color", prueba: "no_es", opciones: ["Rojo"] }] } }),
    )
    expect(formFromSections(sectionsFromForm(form))).toEqual(form)
  })

  it("una regla sobre un dato del sistema y los límites de un número vuelven idénticos al formulario", () => {
    const hours = { dato: "horas_practicas", prueba: "mayor", valor: "0" }
    const form = formOf(
      question("nota", "numero", { ajustes: { minimo: 0, maximo: 10 } }),
      question("precio", "numero", { ajustes: { decimales: true, maximo: 9.5 } }),
      question("sola", "corta", { condiciones: { union: "o", reglas: [hours] } }),
      question("junta", "corta", { condiciones: { union: "y", reglas: [hours, { pregunta: "nota", prueba: "mayor", valor: "7" }, { dato: "modalidad_estudio", prueba: "no_vacia" }] } }),
    )
    expect(formFromSections(sectionsFromForm(form))).toEqual(form)
  })

  it("la forma vieja `mostrar_si` sigue guardándose como `mostrar_si`, y una sola regla de otro tipo pasa a `condiciones`", () => {
    const base = [question("tiene", "opciones", { ajustes: { opciones: ["Sí", "No"] } }), question("n", "numero")]
    const simple = formOf(...base, question("cual", "corta", { mostrar_si: { pregunta: "tiene", opciones: ["Sí"] } }))
    expect(formFromSections(sectionsFromForm(simple))).toEqual(simple)
    const one = formOf(...base, question("cual", "corta", { condiciones: { union: "o", reglas: [{ pregunta: "n", prueba: "vacia" }] } }))
    expect(formFromSections(sectionsFromForm(one))).toEqual(one)
  })
})
