import { describe, expect, it } from "vitest"
import { parseSettings } from "@/lib/accessibilityPreferences"

describe("preferencias guardadas con valores inesperados", () => {
  it.each(['{"textSize":"toString"}', '{"textSize":{"toString":1}}', '{"textSize":["115"]}'])("usa el tamaño por defecto con %s", (raw) => {
    expect(parseSettings(raw).fontScale).toBe(1.15)
  })

  it("olvida la lectura de texto guardada antes", () => {
    expect(parseSettings('{"speech":true,"readingMode":true}')).toEqual({ fontScale: 1.15, theme: "default", readingMode: true, textSpacing: false, reduceEffects: false })
  })
})
