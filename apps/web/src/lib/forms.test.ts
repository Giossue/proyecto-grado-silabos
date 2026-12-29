import { describe, expect, it, vi } from "vitest"
import { z } from "zod"
import { ApiError } from "@/api/client"
import { applyApiErrors, generalMessage, schemaResolver } from "@/lib/forms"

const schema = z.object({ name: z.string().min(1, "Escriba el nombre.") })
const resolve = (keepPeriods?: boolean) =>
  schemaResolver(schema, keepPeriods === undefined ? undefined : { keepPeriods })({ name: "" }, undefined, { fields: {}, shouldUseNativeValidation: false, criteriaMode: "all" })

describe("schemaResolver", () => {
  it("drops the final period of the messages by default", async () => {
    expect((await resolve()).errors.name?.message).toBe("Escriba el nombre")
  })

  it("keeps the final period when the form asks for it", async () => {
    const { errors } = await resolve(true)
    expect(errors.name?.message).toBe("Escriba el nombre.")
    expect(Object.values(errors.name?.types ?? {}).flat()).toEqual(["Escriba el nombre."])
  })
})

describe("applyApiErrors", () => {
  it("focuses only the first field that the server rejected", () => {
    const setError = vi.fn()
    applyApiErrors(setError, new ApiError("Datos inválidos", 422, { email: ["El correo ya existe"], name: ["Falta el nombre"] }), { fallback: "No se pudo guardar" })

    expect(setError).toHaveBeenCalledTimes(2)
    expect(setError.mock.calls[0]).toEqual(["email", expect.objectContaining({ type: "server", message: "El correo ya existe" }), { shouldFocus: true }])
    expect(setError.mock.calls[1]).toEqual(["name", expect.objectContaining({ type: "server", message: "Falta el nombre" }), { shouldFocus: false }])
  })

  it("keeps the general message without moving the focus when no field was rejected", () => {
    const setError = vi.fn()
    applyApiErrors(setError, new Error("sin red"), { fallback: "No se pudo guardar" })

    expect(setError).toHaveBeenCalledWith("root.server", { type: "server", message: "No se pudo guardar" })
  })

  it.each([
    ["un fallo interno del servidor", new ApiError("Server Error", 500)],
    ["un rechazo sin texto", new ApiError("", 403)],
  ])("%s se dice con el texto de la ventana", (_, reason) => {
    const setError = vi.fn()
    applyApiErrors(setError, reason, { fallback: "No se pudo guardar" })

    expect(setError.mock.calls).toEqual([["root.server", { type: "server", message: "No se pudo guardar" }]])
  })
})

describe("generalMessage", () => {
  const error = (message: string) => ({ type: "server", message })

  it("da el error que no pertenece a ningún campo de la ventana", () => {
    expect(generalMessage({ root: { server: error("No se pudo guardar") } }, ["nombre"])).toBe("No se pudo guardar")
    expect(generalMessage({ nombre: error("Falta el nombre"), registro: error("El registro cambió") }, ["nombre"])).toBe("El registro cambió")
  })

  it("calla lo que ya se ve junto a su campo", () => {
    expect(generalMessage<{ nombre: string; filas: { code: string }[] }>({ nombre: error("Falta el nombre"), filas: [{ code: error("Falta el código") }] }, ["nombre", "filas"])).toBeUndefined()
    expect(generalMessage({}, ["nombre"])).toBeUndefined()
  })

  it("todo formulario que recibe errores del servidor los muestra, también sin conexión", () => {
    const forms = Object.entries(import.meta.glob<string>("/src/{app,components}/**/*.tsx", { query: "?raw", import: "default", eager: true })).filter(([path, code]) => !path.includes(".test.") && code.includes("applyApiErrors("))
    const paths = (found: typeof forms): string[] => found.map(([path]) => path)
    expect(forms.length).toBeGreaterThan(12)
    expect(paths(forms.filter(([, code]) => !/\b(general|server)Message\(/.test(code)))).toEqual([])
    expect(paths(forms.filter(([, code]) => /instanceof ApiError\) applyApiErrors/.test(code)))).toEqual([])
  })
})
