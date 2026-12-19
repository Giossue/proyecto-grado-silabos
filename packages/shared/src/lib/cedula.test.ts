import { describe, expect, it } from "vitest"
import { isValidCedula } from "./cedula"

describe("isValidCedula", () => {
  it.each(["0102030400", "1710034065", "3001234560"])("acepta %s", (value) => expect(isValidCedula(value)).toBe(true))

  it.each(["", "123", "0102030406", "9902030405", "0162030405", "01020304050", "010203040a", " 0102030400"])("rechaza «%s»", (value) => expect(isValidCedula(value)).toBe(false))
})
