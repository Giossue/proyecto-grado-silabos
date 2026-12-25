import { describe, expect, it } from "vitest"
import { GenerationRejected, removalRequired, requestBoolean } from "./inProgressWorkHelpers"

describe("requestBoolean", () => {
  it("accepts the PHP truthy forms", () => {
    for (const value of [true, 1, "1", "true", " TRUE ", "on", "Yes"]) expect(requestBoolean(value)).toBe(true)
  })

  it("rejects everything else", () => {
    for (const value of [false, 0, 2, "0", "false", "off", "no", "", null, undefined, {}, []]) expect(requestBoolean(value)).toBe(false)
  })
})

describe("GenerationRejected", () => {
  it("carries the field errors", () => {
    const error = new GenerationRejected({ subject: ["falta"] })
    expect(error).toBeInstanceOf(Error)
    expect(error.message).toBe("generation rejected")
    expect(error.errors).toEqual({ subject: ["falta"] })
  })
})

describe("removalRequired", () => {
  it("counts the syllabi nobody started that will be removed", () => {
    expect(removalRequired(2)).toEqual({ purge_required: ["Este cambio eliminará 2 sílabos sin iniciar de esta materia. Cada docente recibirá un aviso."], purge_count: ["2"] })
    expect(removalRequired(1).purge_required).toEqual(["Este cambio eliminará 1 sílabo sin iniciar de esta materia. El docente recibirá un aviso."])
  })
})
