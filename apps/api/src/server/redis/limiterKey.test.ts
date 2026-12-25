import { describe, expect, it } from "vitest"
import { limiterKey } from "./limiterKey"

describe("limiterKey", () => {
  it("deja igual una clave normal y resume una larguísima sin confundir dos distintas", () => {
    expect(limiterKey("login:ana@ueb.edu.ec|10.0.0.1")).toBe("login:ana@ueb.edu.ec|10.0.0.1")
    const long = limiterKey(`login:${"a".repeat(1_000_000)}`)
    expect(long.length).toBeLessThan(120)
    expect(limiterKey(`login:${"a".repeat(999_999)}b`)).not.toBe(long)
  })
})
