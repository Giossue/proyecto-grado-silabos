// @vitest-environment node
import { describe, expect, it } from "vitest"
import { StoredFormInvalid, storedForm, writableForm } from "./formTemplate"

const FORM = { secciones: [{ clave: "datos", titulo: "Datos", preguntas: [{ clave: "tema", nombre: "Tema", tipo: "corta", obligatoria: true }] }] }

describe("el formulario guardado", () => {
  it("para escribir respuestas se usa tal cual cuando es válido", () => {
    expect(writableForm(FORM)).toEqual(storedForm(FORM))
    expect(formQuestionsOf(writableForm(FORM))).toEqual(["tema"])
  })

  it("para escribir respuestas nunca se toma como vacío: si no es válido, se detiene", () => {
    for (const broken of [{ secciones: "rota" }, null, { secciones: [{ clave: "datos" }] }]) {
      expect(() => writableForm(broken)).toThrow(StoredFormInvalid)
    }
    expect(() => writableForm({ secciones: "rota" })).toThrow("El formulario guardado de la plantilla no pasa la validación; no se tocan las respuestas.")
  })

  it("para mostrar sigue siendo tolerante", () => {
    expect(storedForm({ secciones: "rota" })).toEqual({ secciones: [] })
  })
})

function formQuestionsOf(form: ReturnType<typeof writableForm>): string[] {
  return form.secciones.flatMap((section) => section.preguntas.map((question) => question.clave))
}
