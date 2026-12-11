import { expect, it } from "vitest"
import { wordFields } from "@/components/domain/configuration/templateWordFields"

it("ofrece los datos del sistema en orden y deja al formulario lo que solo sabe el docente", () => {
  const variable = (key: string, label: string) => ({ key, label, sample: "" })
  const system = [variable("nombre_facultad", "Nombre de la facultad"), variable("formacion_docente", "Formación"), variable("ciclo_asignatura", "Ciclo"), variable("nombre_campus", "Campus"), variable("correquisitos_asignatura", "Correquisitos")]

  expect(wordFields([], system)).toEqual([
    { clave: "sistema:ciclo_asignatura", nombre: "Ciclo" },
    { clave: "sistema:nombre_facultad", nombre: "Nombre de la facultad" },
  ])
})
