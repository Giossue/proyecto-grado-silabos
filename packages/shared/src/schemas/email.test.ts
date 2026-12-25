import { describe, expect, it } from "vitest"
import { filterEmailShape } from "./email"

describe("filterEmailShape", () => {
  it.each(["ana@ueb.edu.ec", "josue.pintado@ueb.edu.ec", "a+b@x-y.ec", '"ana.maria"@ueb.edu.ec', "a@xn--ueb-1a.ec", "a@[127.0.0.1]", `${"a".repeat(64)}@ueb.edu.ec`])("acepta %s", (email) => {
    expect(filterEmailShape(email)).toBe("valid")
  })

  it.each(["ana", "ana@", "@ueb.edu.ec", "ana@ueb", "a..b@ueb.edu.ec", "ana@-ueb.ec", "ana@ueb-.ec", "a b@ueb.edu.ec", `${"a".repeat(65)}@ueb.edu.ec`, `a@${"b".repeat(64)}.ec`, 7])("rechaza %s", (email) => {
    expect(filterEmailShape(email)).toBe("invalid")
  })

  it("un correo preparado para trabar el servidor se rechaza al instante", () => {
    const from = performance.now()
    for (const text of [`a@${"a.".repeat(150)}!`, 'a"'.repeat(160), `a@${"xn--a.".repeat(52)}!`, `a@${"a-".repeat(155)}!`, `"${"\\a".repeat(155)}!`]) expect(filterEmailShape(text)).toBe("invalid")
    expect(performance.now() - from).toBeLessThan(200)
  })
})
