// @vitest-environment node
import { describe, expect, it } from "vitest"
import { pathName, stampOf } from "./slug"

describe("nombres de archivo legibles", () => {
  it("escribe la fecha y la hora con segundos en la hora de la institución", () => {
    expect(stampOf(1_800_000_000)).toBe("2027-01-15-03-00-00")
    expect(stampOf("2026-11-24T15:00:00+00:00")).toBe("2026-11-24-10-00-00")
    expect(stampOf("2026-11-24T04:59:59+00:00")).toBe("2026-11-23-23-59-59")
  })

  it("convierte nombres con tildes y símbolos en carpetas simples y usa el respaldo si queda vacío", () => {
    expect(pathName("Facultad de Ciencias Administrativas, Gestión Empresarial e Informática", "facultad")).toBe("facultad-de-ciencias-administrativas-gestion-empresarial-e-informatica")
    expect(pathName("Cálculo III", "silabo")).toBe("calculo-iii")
    expect(pathName("¿¡!?", "silabo")).toBe("silabo")
  })
})
