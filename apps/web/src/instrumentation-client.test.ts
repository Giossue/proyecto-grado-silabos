import { describe, expect, it } from "vitest"
import { z } from "zod"

describe("instrumentation-client", () => {
  it("turns off zod's compiled parsers before the app runs, so the CSP never sees an eval", async () => {
    await import("./instrumentation-client")

    expect(z.config().jitless).toBe(true)
  })
})
