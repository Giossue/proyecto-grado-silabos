import { render } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { FeedbackAlert } from "@/components/domain/FeedbackAlert"

describe("FeedbackAlert", () => {
  afterEach(() => vi.restoreAllMocks())

  it("al aparecer, y al cambiar lo que dice, se trae a la vista", () => {
    const seen = vi.spyOn(Element.prototype, "scrollIntoView")
    const { rerender, getByRole } = render(<FeedbackAlert message="No se pudo crear la cuenta" />)
    expect(seen.mock.contexts).toEqual([getByRole("alert")])
    expect(seen).toHaveBeenCalledWith({ block: "nearest" })

    rerender(<FeedbackAlert message="No se pudo crear la cuenta" />)
    expect(seen).toHaveBeenCalledTimes(1)
    rerender(<FeedbackAlert message="El correo ya existe" />)
    expect(seen).toHaveBeenCalledTimes(2)
  })

  it("los formularios dicen sus fallos con esta pieza, no con un recuadro hecho a mano", () => {
    const sources = Object.entries(import.meta.glob<string>("/src/{app,components}/**/*.tsx", { query: "?raw", import: "default", eager: true })).filter(([path, code]) => !path.includes(".test.") && /\b(applyApiErrors|serverMessage|generalMessage)\(/.test(code))
    expect(sources.length).toBeGreaterThan(14)
    expect(sources.filter(([, code]) => !code.includes("<FeedbackAlert") || /<Alert variant="destructive"/.test(code)).map(([path]) => path)).toEqual([])
  })
})
