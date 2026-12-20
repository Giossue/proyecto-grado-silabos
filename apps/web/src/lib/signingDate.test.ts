import { describe, expect, it } from "vitest"
import { defaultSigningDate, isSigningDateValid } from "@/lib/signingDate"

const period = { starts_on: "2027-01-04", ends_on: "2027-05-28" }

describe("fecha que se elige al firmar", () => {
  it("sale con hoy si cae dentro del periodo, y vacía si no", () => {
    expect(defaultSigningDate("2027-02-10", period)).toBe("2027-02-10")
    expect(defaultSigningDate("2027-01-04", period)).toBe("2027-01-04")
    expect(defaultSigningDate("2027-05-28", period)).toBe("2027-05-28")
    expect(defaultSigningDate("2026-12-20", period)).toBe("")
    expect(defaultSigningDate("2027-05-29", period)).toBe("")
  })

  it("sin fechas del periodo sale con hoy", () => {
    expect(defaultSigningDate("2026-12-20", null)).toBe("2026-12-20")
    expect(defaultSigningDate("2026-12-20", undefined)).toBe("2026-12-20")
  })

  it("solo sirve un día del calendario dentro del periodo", () => {
    expect(isSigningDateValid("2027-03-01", period)).toBe(true)
    expect(isSigningDateValid("2027-01-03", period)).toBe(false)
    expect(isSigningDateValid("2027-05-29", period)).toBe(false)
    expect(isSigningDateValid("", period)).toBe(false)
    expect(isSigningDateValid("01-03-2027", period)).toBe(false)
    expect(isSigningDateValid("2027-03-01", null)).toBe(true)
  })
})
